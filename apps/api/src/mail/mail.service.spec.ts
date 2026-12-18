import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, Logger } from '@nestjs/common';
import Mail from 'nodemailer/lib/mailer';

import { createTestEnvironment } from '../config/testing/test-environment';

import {
  createSmtpTransport,
  DEFAULT_MAIL_RETRY_POLICY,
  MAIL_QUEUE,
  MailService,
} from './mail.service';

import type { JobHandler, JobQueueService } from '../jobs/job-queue.service';
import type { MailMessage } from './mail-message';
import type { Job } from 'pg-boss';

const MESSAGE: MailMessage = {
  to: 'camille.martin@example.org',
  subject: 'Bienvenue',
  text: 'Bonjour Camille',
  html: '<p>Bonjour Camille</p>',
};

function createJobQueue(): {
  addWorker: jest.Mock<JobQueueService['addWorker']>;
  send: jest.Mock<JobQueueService['send']>;
} {
  return {
    addWorker: jest.fn<JobQueueService['addWorker']>().mockResolvedValue(),
    send: jest.fn<JobQueueService['send']>().mockResolvedValue('job-1'),
  };
}

function createService(jobQueue = createJobQueue()): MailService {
  const environment = createTestEnvironment({
    mail: { host: 'localhost', port: 1025, secure: false, from: 'Lootopia <no-reply@example.org>' },
  });
  return new MailService(
    environment,
    jobQueue as unknown as JobQueueService,
    DEFAULT_MAIL_RETRY_POLICY,
  );
}

// Starts the service and returns the handler it registered on the mail queue.
async function startWorker(): Promise<JobHandler<MailMessage>> {
  const jobQueue = createJobQueue();
  await createService(jobQueue).onModuleInit();
  return jobQueue.addWorker.mock.calls[0]?.[2] as JobHandler<MailMessage>;
}

function mailJob(retryCount = 0): Job<MailMessage> {
  return { id: 'job-1', name: MAIL_QUEUE, data: MESSAGE, retryCount } as Job<MailMessage>;
}

describe('MailService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates the mail queue with bounded retries and a job expiry, and starts its worker', async () => {
    const jobQueue = createJobQueue();

    await createService(jobQueue).onModuleInit();

    expect(jobQueue.addWorker).toHaveBeenCalledWith(
      'mail',
      {
        retryLimit: 5,
        retryDelay: 60,
        retryBackoff: true,
        retryDelayMax: 3600,
        expireInSeconds: 600,
        deleteAfterSeconds: 86_400,
      },
      expect.any(Function),
    );
  });

  it('creates the mail queue before the first e-mail sent ahead of onModuleInit, and only once', async () => {
    const jobQueue = createJobQueue();
    const service = createService(jobQueue);

    await service.send(MESSAGE);
    await service.onModuleInit();

    expect(jobQueue.addWorker).toHaveBeenCalledTimes(1);
    expect(jobQueue.addWorker.mock.invocationCallOrder[0]).toBeLessThan(
      jobQueue.send.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('puts the e-mail on the mail queue and returns the job id', async () => {
    const jobQueue = createJobQueue();

    await expect(createService(jobQueue).send(MESSAGE)).resolves.toBe('job-1');
    expect(jobQueue.send).toHaveBeenCalledWith('mail', MESSAGE);
  });
});

describe('MailService recipient', () => {
  it.each([
    ['a list of addresses', 'camille.martin@example.org, intrus@example.net'],
    ['a list separated by a semicolon', 'camille.martin@example.org;intrus@example.net'],
    ['a display name', 'Camille <camille.martin@example.org>'],
    ['a line break', 'camille.martin@example.org\r\nBcc: intrus@example.net'],
    ['no address', 'camille.martin'],
  ])('refuses %s without queuing the e-mail or quoting the address', async (_case, to) => {
    const jobQueue = createJobQueue();

    const sending = createService(jobQueue).send({ ...MESSAGE, to });

    await expect(sending).rejects.toBeInstanceOf(BadRequestException);
    await expect(sending).rejects.not.toThrow(/example/u);
    expect(jobQueue.send).not.toHaveBeenCalled();
  });
});

describe('MailService worker', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends a queued e-mail by SMTP with the configured sender, text and HTML versions', async () => {
    const sendMail = jest.spyOn(Mail.prototype, 'sendMail').mockResolvedValue({} as never);
    jest.spyOn(Logger.prototype, 'log').mockReturnValue();
    const deliver = await startWorker();

    await deliver(mailJob());

    expect(sendMail.mock.calls[0]?.[0]).toEqual({
      from: 'Lootopia <no-reply@example.org>',
      ...MESSAGE,
    });
  });

  it('logs a sent e-mail by its job id, without the address', async () => {
    jest.spyOn(Mail.prototype, 'sendMail').mockResolvedValue({} as never);
    const log = jest.spyOn(Logger.prototype, 'log').mockReturnValue();
    const deliver = await startWorker();

    await deliver(mailJob());

    expect(log).toHaveBeenCalledWith('E-mail job job-1 sent');
  });

  it('closes the SMTP connection at application shutdown, after the queue has stopped', () => {
    const service = createService();
    const close = jest
      .spyOn((service as unknown as { transport: Mail }).transport, 'close')
      .mockReturnValue();

    service.onApplicationShutdown();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('fails the job on an SMTP failure so that the queue retries, without the address in the log or the error', async () => {
    const failure = Object.assign(new Error('550 <camille.martin@example.org> rejected'), {
      code: 'EENVELOPE',
    });
    jest.spyOn(Mail.prototype, 'sendMail').mockRejectedValue(failure as never);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const deliver = await startWorker();

    // A new error, without cause nor SMTP fields: the queue stores it in the job output.
    await expect(deliver(mailJob(2))).rejects.toStrictEqual(
      new Error('E-mail not sent (Error EENVELOPE)'),
    );
    expect(warn).toHaveBeenCalledWith('E-mail job job-1 not sent, attempt 3 (Error EENVELOPE)');
  });
});

describe('createSmtpTransport', () => {
  const settings = {
    host: 'smtp.example.org',
    port: 587,
    secure: false,
    from: 'Lootopia <no-reply@example.org>',
  };

  it('requires STARTTLS when credentials are sent on a non-TLS port', () => {
    const transport = createSmtpTransport({
      ...settings,
      auth: { user: 'api', password: 's3cret' },
    });

    expect(transport.options).toMatchObject({
      requireTLS: true,
      auth: { user: 'api', pass: 's3cret' },
    });
  });

  it('requires STARTTLS without credentials on a remote server, so that e-mails never travel in clear', () => {
    expect(createSmtpTransport(settings).options).toMatchObject({ requireTLS: true });
  });

  it.each(['localhost', 'LOCALHOST', '127.0.0.1', '::1'])(
    'does not require STARTTLS without credentials on this machine (%s, local Mailpit)',
    (host) => {
      expect(createSmtpTransport({ ...settings, host }).options).toMatchObject({
        requireTLS: false,
      });
    },
  );

  it('requires STARTTLS with credentials even on this machine', () => {
    const transport = createSmtpTransport({
      ...settings,
      host: 'localhost',
      auth: { user: 'api', password: 's3cret' },
    });

    expect(transport.options).toMatchObject({ requireTLS: true });
  });

  it('leaves TLS to the connection itself when SMTP_SECURE is set', () => {
    expect(createSmtpTransport({ ...settings, port: 465, secure: true }).options).toMatchObject({
      requireTLS: false,
    });
  });

  it('reuses one SMTP connection for the next e-mails', () => {
    expect(createSmtpTransport(settings).options).toMatchObject({
      pool: true,
      maxConnections: 1,
      maxMessages: 100,
    });
  });

  it('bounds each step of the SMTP call', () => {
    expect(createSmtpTransport(settings).options).toMatchObject({
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  });
});
