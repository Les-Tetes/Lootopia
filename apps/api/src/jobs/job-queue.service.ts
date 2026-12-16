// Background job queue (cahier § 8.1, § 8.9): pg-boss runs inside the API process and keeps its jobs in
// PostgreSQL, in a schema of its own that it creates and migrates at startup.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { PgBoss } from 'pg-boss';

import { ENVIRONMENT } from '../config/environment';
import { describeError } from '../logging/describe-error';

import type { Environment } from '../config/environment';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Job, QueueOptions } from 'pg-boss';

// PostgreSQL schema of the queue. Its own token so that an integration test can use a schema of its own.
export const JOB_QUEUE_SCHEMA = Symbol('JOB_QUEUE_SCHEMA');
export const DEFAULT_JOB_QUEUE_SCHEMA = 'pgboss';

// Scheduled jobs follow the time of the players (cahier § 8.9: "chaque nuit").
const SCHEDULE_TIME_ZONE = 'Europe/Paris';
const CONNECTION_TIMEOUT_MS = 5000;
const POOL_MAX_CONNECTIONS = 5;
// On shutdown, running jobs get this long to finish; an interrupted job is retried at the next start.
const STOP_TIMEOUT_MS = 10_000;

export type JobHandler<T> = (job: Job<T>) => Promise<void>;

@Injectable()
export class JobQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobQueueService.name);
  private readonly boss: PgBoss;

  public constructor(@Inject(ENVIRONMENT) environment: Environment, @Inject(JOB_QUEUE_SCHEMA) schema: string) {
    this.boss = new PgBoss({
      connectionString: environment.databaseUrl,
      schema,
      max: POOL_MAX_CONNECTIONS,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    });
    // Without a listener, an 'error' event would stop the process. The message may quote job data.
    this.boss.on('error', (error) => {
      this.logger.error(`Job queue error (${describeError(error)})`);
    });
  }

  // The API refuses to start when the queue cannot start: the jobs would never run.
  public async onModuleInit(): Promise<void> {
    await this.boss.start();
  }

  public async onModuleDestroy(): Promise<void> {
    await this.boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
  }

  // Creates the queue (with its retry and retention options) if it does not exist, then starts a worker on it.
  // Call it from onApplicationBootstrap: the queue is started by then. The handler throws to have the job retried.
  public async addWorker<T extends object>(queue: string, options: QueueOptions, handler: JobHandler<T>): Promise<void> {
    await this.boss.createQueue(queue, options);
    await this.boss.work<T>(queue, async (jobs) => {
      await Promise.all(
        jobs.map(async (job) => {
          await handler(job);
        }),
      );
    });
  }

  // Adds a job to a queue created by addWorker. Returns the job id.
  public async send(queue: string, data: object): Promise<string> {
    const id = await this.boss.send(queue, data);
    if (id === null) {
      throw new Error(`Job not created on queue ${queue}`);
    }
    return id;
  }

  // Declares a scheduled job: `handler` runs at each occurrence of the cron expression (Paris time),
  // on one API instance only. Calling it again with another expression replaces the schedule.
  public async schedule(queue: string, cron: string, handler: () => Promise<void>, options: QueueOptions = {}): Promise<void> {
    await this.addWorker(queue, options, handler);
    await this.boss.schedule(queue, cron, null, { tz: SCHEDULE_TIME_ZONE });
  }
}
