// Sends the e-mails (cahier § 8.1, RG-26): each message is put on a queue, then sent by SMTP (Nodemailer) by a
// worker. A failed sending is retried a bounded number of times, then the job is left failed.
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { createTransport } from 'nodemailer';

import { ENVIRONMENT } from '../config/environment';
import { JobQueueService } from '../jobs/job-queue.service';
import { describeError } from '../logging/describe-error';

import type { Environment, MailSettings } from '../config/environment';
import type { MailMessage } from './mail-message';
import type { OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import type { Transporter } from 'nodemailer';
import type { Job, QueueOptions } from 'pg-boss';

export const MAIL_QUEUE = 'mail';

// Retries of a failed sending. Its own token so that an integration test can make them fast.
export const MAIL_RETRY_POLICY = Symbol('MAIL_RETRY_POLICY');
export type MailRetryPolicy = Pick<
  QueueOptions,
  'retryLimit' | 'retryDelay' | 'retryBackoff' | 'retryDelayMax'
>;
// 5 retries, 1 minute apart then doubling (2, 4, 8, 16 minutes): about half an hour of SMTP outage covered.
export const DEFAULT_MAIL_RETRY_POLICY: MailRetryPolicy = {
  retryLimit: 5,
  retryDelay: 60,
  retryBackoff: true,
  retryDelayMax: 3600,
};

// An SMTP server that does not answer must not hold a worker: each step of the call is bounded.
const SMTP_CONNECTION_TIMEOUT_MS = 10_000;
const SMTP_GREETING_TIMEOUT_MS = 10_000;
const SMTP_SOCKET_TIMEOUT_MS = 30_000;
// A job still active after this delay (process stopped in the middle) is retried. Far above the time of one SMTP
// call (a slow server resets the inactivity timeout at each answer), so that a slow sending is not sent twice.
const MAIL_JOB_EXPIRE_SECONDS = 600;
// The job holds the whole e-mail (address, links): deleted about 1 day after it is sent or abandoned, the time for
// the hourly maintenance of the queue to pass (RGPD, risk R12).
const MAIL_JOB_DELETE_AFTER_SECONDS = 86_400;

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '::1']);

function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.toLowerCase());
}

// Nodemailer reads a list ("a@x.fr, b@y.fr") or a display name ("Name <a@x.fr>") as recipients: an e-mail with a
// one-time link must reach one person only, so only one bare address is accepted. The address is not quoted in the
// error (it would reach the logs).
export function assertSingleRecipient(to: string): void {
  if (!isEmail(to)) {
    throw new BadRequestException('The recipient of an e-mail must be one e-mail address');
  }
}

export function createSmtpTransport(settings: MailSettings): Transporter {
  return createTransport({
    // One worker sends one e-mail at a time: its connection is kept open for the next ones (no TLS handshake and
    // authentication for each e-mail), and renewed after a hundred messages.
    pool: true,
    maxConnections: 1,
    maxMessages: 100,
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    ...(settings.auth !== undefined && {
      auth: { user: settings.auth.user, pass: settings.auth.password },
    }),
    connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
    socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    // On a non-TLS port, refuse to send if the server does not offer STARTTLS: the credentials, and the address and
    // links of the e-mail, never travel in clear. Only a server on this machine (local Mailpit) is exempted.
    requireTLS: !settings.secure && (settings.auth !== undefined || !isLoopbackHost(settings.host)),
  });
}

@Injectable()
export class MailService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter;
  private readonly from: string;
  private worker: Promise<void> | undefined;

  public constructor(
    @Inject(ENVIRONMENT) environment: Environment,
    private readonly jobQueue: JobQueueService,
    @Inject(MAIL_RETRY_POLICY) private readonly retryPolicy: MailRetryPolicy,
  ) {
    this.transport = createSmtpTransport(environment.mail);
    this.from = environment.mail.from;
  }

  // Sends one e-mail; on failure, returns the description of the error (class and code) instead of the error.
  private async sendOnce({ to, subject, text, html }: MailMessage): Promise<string | undefined> {
    try {
      await this.transport.sendMail({ from: this.from, to, subject, text, html });
      return undefined;
    } catch (error: unknown) {
      return describeError(error);
    }
  }

  private async deliver(job: Job<MailMessage>): Promise<void> {
    const failure = await this.sendOnce(job.data);
    // The logs name the job, never the recipient: even masked, an address on a personal domain points to the person
    // (cahier § 8.7, technical logs kept 6 months without personal data in clear).
    if (failure !== undefined) {
      this.logger.warn(
        `E-mail job ${job.id} not sent, attempt ${String(job.retryCount + 1)} (${failure})`,
      );
      // Thrown so that the queue retries the job until the retry limit, then marks it failed. Not the SMTP error: the
      // queue stores the thrown error, its cause included, in the job output, and the message and fields of the SMTP
      // error (rejected recipients, server response) quote the address.
      throw new Error(`E-mail not sent (${failure})`);
    }
    this.logger.log(`E-mail job ${job.id} sent`);
  }

  // Creates the mail queue and its worker once, by whichever comes first of onModuleInit and send: another
  // provider may send an e-mail from its own init hook, before onModuleInit runs here.
  private async startWorker(): Promise<void> {
    this.worker ??= this.jobQueue.addWorker<MailMessage>(
      MAIL_QUEUE,
      {
        ...this.retryPolicy,
        expireInSeconds: MAIL_JOB_EXPIRE_SECONDS,
        deleteAfterSeconds: MAIL_JOB_DELETE_AFTER_SECONDS,
      },
      async (job) => {
        await this.deliver(job);
      },
    );
    await this.worker;
  }

  public async onModuleInit(): Promise<void> {
    await this.startWorker();
  }

  // After every onModuleDestroy hook, so after the queue has let the running jobs finish: closing the SMTP connection
  // earlier would fail the e-mail being sent during a restart.
  public onApplicationShutdown(): void {
    this.transport.close();
  }

  // Puts the e-mail on the queue and returns at once; the sending happens in the background. Returns the job id.
  public async send(message: MailMessage): Promise<string> {
    assertSingleRecipient(message.to);
    await this.startWorker();
    return await this.jobQueue.send(MAIL_QUEUE, message);
  }
}
