import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { PgBoss } from 'pg-boss';

import { createTestEnvironment } from '../config/testing/test-environment';

import { JobQueueService } from './job-queue.service';

import type { Job } from 'pg-boss';

// No connection is opened: every pg-boss call used here is mocked.
function createService(): JobQueueService {
  return new JobQueueService(
    createTestEnvironment({ databaseUrl: 'postgresql://user:password@localhost:5432/test' }),
    'pgboss',
  );
}

function fakeJob(data: object): Job {
  return { id: 'job-1', name: 'queue', data, retryCount: 0 } as Job;
}

// Mocks the pg-boss calls that open connections; returns the mock of start().
function mockPgBoss(): jest.SpiedFunction<PgBoss['start']> {
  jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
  jest.spyOn(PgBoss.prototype, 'updateQueue').mockResolvedValue();
  return jest
    .spyOn(PgBoss.prototype, 'start')
    .mockResolvedValue(Object.create(PgBoss.prototype) as PgBoss);
}

describe('JobQueueService lifecycle', () => {
  let start: jest.SpiedFunction<PgBoss['start']>;

  beforeEach(() => {
    start = mockPgBoss();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts pg-boss when the module starts', async () => {
    await createService().onModuleInit();

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('starts pg-boss only once when a worker is added before the module starts', async () => {
    jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const service = createService();

    await service.addWorker('reports', {}, jest.fn<() => Promise<void>>().mockResolvedValue());
    await service.onModuleInit();

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('starts pg-boss before sending a job', async () => {
    jest.spyOn(PgBoss.prototype, 'send').mockResolvedValue('job-42');

    await createService().send('reports', {});

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('stops pg-boss gracefully, with a time limit, when the module is destroyed', async () => {
    const stop = jest.spyOn(PgBoss.prototype, 'stop').mockResolvedValue();
    const service = createService();
    await service.onModuleInit();

    await service.onModuleDestroy();

    expect(stop).toHaveBeenCalledWith({ graceful: true, timeout: 30_000 });
  });

  it('does not stop pg-boss that never started', async () => {
    const stop = jest.spyOn(PgBoss.prototype, 'stop').mockResolvedValue();

    await createService().onModuleDestroy();

    expect(stop).not.toHaveBeenCalled();
  });

  it('logs a pg-boss error by its class and code only', () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const boss = jest.spyOn(PgBoss.prototype, 'on');
    createService();
    const listener = boss.mock.calls.find(([event]) => event === 'error')?.[1] as unknown as (
      error: Error,
    ) => void;

    listener(Object.assign(new Error('job data: camille@example.org'), { code: 'ECONNRESET' }));

    expect(logError).toHaveBeenCalledWith('Job queue error (Error ECONNRESET)');
  });
});

describe('JobQueueService performance settings', () => {
  beforeEach(() => {
    mockPgBoss();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('polls every 5 seconds, and takes the next job at once while jobs wait', async () => {
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');

    await createService().addWorker(
      'reports',
      {},
      jest.fn<() => Promise<void>>().mockResolvedValue(),
    );

    expect(work.mock.calls[0]?.[1]).toEqual({
      pollingIntervalSeconds: 5,
      burstWhenBatchFull: true,
    });
  });

  it('gives the queue 5 connections of its own and an hourly maintenance of the finished jobs', () => {
    const { config } = (createService() as unknown as { boss: PgBoss }).boss.getDb() as unknown as {
      config: { max: number; maintenanceIntervalSeconds: number };
    };

    expect(config).toMatchObject({ max: 5, maintenanceIntervalSeconds: 3600 });
  });
});

describe('JobQueueService queues', () => {
  beforeEach(() => {
    mockPgBoss();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('applies the queue options to an existing queue too', async () => {
    jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const queueUpdate = jest.spyOn(PgBoss.prototype, 'updateQueue').mockResolvedValue();

    await createService().addWorker(
      'reports',
      { retryLimit: 3 },
      jest.fn<() => Promise<void>>().mockResolvedValue(),
    );

    expect(queueUpdate).toHaveBeenCalledWith('reports', { retryLimit: 3 });
  });

  it('leaves the options of a queue declared without options untouched', async () => {
    jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const queueUpdate = jest.spyOn(PgBoss.prototype, 'updateQueue').mockResolvedValue();

    await createService().addWorker(
      'reports',
      {},
      jest.fn<() => Promise<void>>().mockResolvedValue(),
    );

    expect(queueUpdate).not.toHaveBeenCalled();
  });

  it('creates the queue with its options, then runs the handler for each job of a batch', async () => {
    const queueCreation = jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const handler = jest.fn<(job: Job) => Promise<void>>().mockResolvedValue();

    await createService().addWorker('reports', { retryLimit: 3 }, handler);
    const runBatch = work.mock.calls[0]?.[2] as (jobs: Job[]) => Promise<void>;
    await runBatch([fakeJob({ n: 1 }), fakeJob({ n: 2 })]);

    expect(queueCreation).toHaveBeenCalledWith('reports', { retryLimit: 3 });
    expect(handler.mock.calls.map(([job]) => job.data)).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it('rejects the batch when the handler throws, so that pg-boss retries the job', async () => {
    jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');

    await createService().addWorker(
      'reports',
      {},
      jest.fn<() => Promise<void>>().mockRejectedValue(new Error('failed')),
    );
    const runBatch = work.mock.calls[0]?.[2] as (jobs: Job[]) => Promise<void>;

    await expect(runBatch([fakeJob({})])).rejects.toThrow('failed');
  });
});

describe('JobQueueService jobs', () => {
  beforeEach(() => {
    mockPgBoss();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends a job and returns its id', async () => {
    const send = jest.spyOn(PgBoss.prototype, 'send').mockResolvedValue('job-42');

    await expect(createService().send('reports', { n: 1 })).resolves.toBe('job-42');
    expect(send).toHaveBeenCalledWith('reports', { n: 1 });
  });

  it('throws when pg-boss does not create the job', async () => {
    jest.spyOn(PgBoss.prototype, 'send').mockResolvedValue(null);

    await expect(createService().send('reports', {})).rejects.toThrow(
      'Job not created on queue reports',
    );
  });

  it('declares a scheduled job: queue, worker, then cron schedule in Paris time', async () => {
    const queueCreation = jest.spyOn(PgBoss.prototype, 'createQueue').mockResolvedValue();
    const work = jest.spyOn(PgBoss.prototype, 'work').mockResolvedValue('worker-1');
    const schedule = jest.spyOn(PgBoss.prototype, 'schedule').mockResolvedValue();

    await createService().schedule(
      'nightly-purge',
      '0 3 * * *',
      jest.fn<() => Promise<void>>().mockResolvedValue(),
    );

    expect(queueCreation).toHaveBeenCalledWith('nightly-purge', {});
    expect(work.mock.calls[0]?.[0]).toBe('nightly-purge');
    expect(schedule).toHaveBeenCalledWith('nightly-purge', '0 3 * * *', null, {
      tz: 'Europe/Paris',
    });
  });
});
