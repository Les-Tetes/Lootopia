import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { PgBoss } from 'pg-boss';

import { validateEnvironment } from '../config/environment';

import { JobQueueService } from './job-queue.service';

import type { Job } from 'pg-boss';

// No connection is opened: every pg-boss call used here is mocked.
function createService(): JobQueueService {
  return new JobQueueService(validateEnvironment({ DATABASE_URL: 'postgresql://user:password@localhost:5432/test' }), 'pgboss');
}

function fakeJob(data: object): Job {
  return { id: 'job-1', name: 'queue', data, retryCount: 0 } as Job;
}

describe('JobQueueService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts pg-boss when the module starts', async () => {
    const start = jest.spyOn(PgBoss.prototype, 'start').mockResolvedValue(Object.create(PgBoss.prototype) as PgBoss);

    await createService().onModuleInit();

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('stops pg-boss gracefully, with a time limit, when the module is destroyed', async () => {
    const stop = jest.spyOn(PgBoss.prototype, 'stop').mockResolvedValue();

    await createService().onModuleDestroy();

    expect(stop).toHaveBeenCalledWith({ graceful: true, timeout: 10_000 });
  });

  it('logs a pg-boss error by its class and code only', () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const boss = jest.spyOn(PgBoss.prototype, 'on');
    createService();
    const listener = boss.mock.calls.find(([event]) => event === 'error')?.[1] as unknown as (error: Error) => void;

    listener(Object.assign(new Error('job data: camille@example.org'), { code: 'ECONNRESET' }));

    expect(logError).toHaveBeenCalledWith('Job queue error (Error ECONNRESET)');
  });

  it('creates the queue with its options, then runs the handler for each job of a batch', async () => {
    const queueCreation = jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const handler = jest.fn<(job: Job) => Promise<void>>().mockResolvedValue();

    await createService().addWorker('reports', { retryLimit: 3 }, handler);
    const runBatch = work.mock.calls[0]?.[1] as (jobs: Job[]) => Promise<void>;
    await runBatch([fakeJob({ n: 1 }), fakeJob({ n: 2 })]);

    expect(queueCreation).toHaveBeenCalledWith('reports', { retryLimit: 3 });
    expect(handler.mock.calls.map(([job]) => job.data)).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it('rejects the batch when the handler throws, so that pg-boss retries the job', async () => {
    jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');

    await createService().addWorker('reports', {}, jest.fn<() => Promise<void>>().mockRejectedValue(new Error('failed')));
    const runBatch = work.mock.calls[0]?.[1] as (jobs: Job[]) => Promise<void>;

    await expect(runBatch([fakeJob({})])).rejects.toThrow('failed');
  });

  it('sends a job and returns its id', async () => {
    const send = jest.spyOn(PgBoss.prototype, 'send').mockResolvedValue('job-42');

    await expect(createService().send('reports', { n: 1 })).resolves.toBe('job-42');
    expect(send).toHaveBeenCalledWith('reports', { n: 1 });
  });

  it('throws when pg-boss does not create the job', async () => {
    jest.spyOn(PgBoss.prototype, 'send').mockResolvedValue(null);

    await expect(createService().send('reports', {})).rejects.toThrow('Job not created on queue reports');
  });

  it('declares a scheduled job: queue, worker, then cron schedule in Paris time', async () => {
    const queueCreation = jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const schedule = jest.spyOn(PgBoss.prototype, 'schedule').mockResolvedValue();

    await createService().schedule('nightly-purge', '0 3 * * *', jest.fn<() => Promise<void>>().mockResolvedValue());

    expect(queueCreation).toHaveBeenCalledWith('nightly-purge', {});
    expect(work.mock.calls[0]?.[0]).toBe('nightly-purge');
    expect(schedule).toHaveBeenCalledWith('nightly-purge', '0 3 * * *', null, { tz: 'Europe/Paris' });
  });
});
