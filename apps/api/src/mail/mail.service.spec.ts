import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import Mail from 'nodemailer/lib/mailer';

import { validateEnvironment } from '../config/environment';

import { DEFAULT_MAIL_RETRY_POLICY, MAIL_QUEUE, MailService } from './mail.service';

import type { JobHandler, JobQueueService } from '../jobs/job-queue.service';
import type { MailMessage } from './mail-message';
import type { Job } from 'pg-boss';

const MESSAGE: MailMessage = {
  to: 'camille.martin@example.org',
  subject: 'Bienvenue',
  text: 'Bonjour Camille',
  html: '<p>Bonjour Camille</p>',
};

function createJobQueue(): { addWorker: jest.Mock<JobQueueService['addWorker']>; send: jest.Mock<JobQueueService['send']> } {
  return {
    addWorker: jest.fn<JobQueueService['addWorker']>().mockResolvedValue(),
    send: jest.fn<JobQueueService['send']>().mockResolvedValue('job-1'),
  };
}

function createService(jobQueue = createJobQueue()): MailService {
  const environment = validateEnvironment({ DATABASE_URL: 'postgresql://user:password@localhost:5432/test', MAIL_FROM: 'Lootopia <no-reply@example.org>' });
  return new MailService(environment, jobQueue as unknown as JobQueueService, DEFAULT_MAIL_RETRY_POLICY);
}

// Starts the service and returns the handler it registered on the mail queue.
async function startWorker(): Promise<JobHandler<MailMessage>> {
  const jobQueue = createJobQueue();
  await createService(jobQueue).onApplicationBootstrap();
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

    await createService(jobQueue).onApplicationBootstrap();

    expect(jobQueue.addWorker).toHaveBeenCalledWith(
      'mail',
      { retryLimit: 5, retryDelay: 60, retryBackoff: true, retryDelayMax: 3600, expireInSeconds: 120 },
      expect.any(Function),
    );
  });

  it('puts the e-mail on the mail queue and returns the job id', async () => {
    const jobQueue = createJobQueue();

    await expect(createService(jobQueue).send(MESSAGE)).resolves.toBe('job-1');
    expect(jobQueue.send).toHaveBeenCalledWith('mail', MESSAGE);
  });

  it('sends a queued e-mail by SMTP with the configured sender, text and HTML versions', async () => {
    const sendMail = jest.spyOn(Mail.prototype, 'sendMail').mockResolvedValue({} as never);
    jest.spyOn(Logger.prototype, 'log').mockReturnValue();
    const deliver = await startWorker();

    await deliver(mailJob());

    expect(sendMail.mock.calls[0]?.[0]).toEqual({ from: 'Lootopia <no-reply@example.org>', ...MESSAGE });
  });

  it('logs a sent e-mail with a masked address', async () => {
    jest.spyOn(Mail.prototype, 'sendMail').mockResolvedValue({} as never);
    const log = jest.spyOn(Logger.prototype, 'log').mockReturnValue();
    const deliver = await startWorker();

    await deliver(mailJob());

    expect(log).toHaveBeenCalledWith('E-mail sent to c***@example.org');
  });

  it('rethrows an SMTP failure so that the queue retries, and logs it without the address', async () => {
    const failure = Object.assign(new Error('550 <camille.martin@example.org> rejected'), { code: 'EENVELOPE' });
    jest.spyOn(Mail.prototype, 'sendMail').mockRejectedValue(failure as never);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const deliver = await startWorker();

    await expect(deliver(mailJob(2))).rejects.toBe(failure);
    expect(warn).toHaveBeenCalledWith('E-mail to c***@example.org not sent, attempt 3 (Error EENVELOPE)');
  });
});
