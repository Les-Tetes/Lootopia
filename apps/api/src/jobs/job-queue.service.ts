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
// Connections of the queue, on top of those of Prisma: shared by the polls of every worker, the maintenance and
// send(), which runs on request paths (registration): a few more than one worker needs, so that send() never waits.
const POOL_MAX_CONNECTIONS = 5;
// pg-boss deletes the finished jobs in a pass that defaults to every 24 h, so a job could stay up to 48 h after its
// deleteAfterSeconds: hourly keeps the retention (RGPD, mail jobs) close to its setting and the tables small.
const MAINTENANCE_INTERVAL_SECONDS = 3600;
// Polling of a worker: a few e-mails an hour do not justify the 2 s default, around the clock, on each instance.
const POLLING_INTERVAL_SECONDS = 5;
// On shutdown, running jobs get this long to finish (an SMTP call is bounded by 30 s of inactivity); an interrupted
// job is retried once it has expired. The deployment must allow more than this before it kills the process.
const STOP_TIMEOUT_MS = 30_000;

export type JobHandler<T> = (job: Job<T>) => Promise<void>;

@Injectable()
export class JobQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobQueueService.name);
  private readonly boss: PgBoss;
  private starting: Promise<unknown> | undefined;

  public constructor(
    @Inject(ENVIRONMENT) environment: Environment,
    @Inject(JOB_QUEUE_SCHEMA) schema: string,
  ) {
    this.boss = new PgBoss({
      connectionString: environment.databaseUrl,
      schema,
      max: POOL_MAX_CONNECTIONS,
      maintenanceIntervalSeconds: MAINTENANCE_INTERVAL_SECONDS,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    });
    // Without a listener, an 'error' event would stop the process. The message may quote job data.
    this.boss.on('error', (error) => {
      this.logger.error(`Job queue error (${describeError(error)})`);
    });
  }

  // Started once, by whichever comes first of onModuleInit, addWorker and send: Nest does not order the init
  // hooks of the providers of a module, so another provider may use the queue before onModuleInit runs here.
  private async start(): Promise<void> {
    this.starting ??= this.boss.start();
    await this.starting;
  }

  // The API refuses to start when the queue cannot start: the jobs would never run.
  public async onModuleInit(): Promise<void> {
    await this.start();
  }

  public async onModuleDestroy(): Promise<void> {
    // Never started (for example by the OpenAPI generation, which does not initialize the application).
    if (this.starting === undefined) {
      return;
    }
    await this.boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
  }

  // Creates the queue if needed, applies its retry and retention options, then starts a worker on it.
  // Call it from onModuleInit. The handler throws to have the job retried.
  public async addWorker<T extends object>(
    queue: string,
    options: QueueOptions,
    handler: JobHandler<T>,
  ): Promise<void> {
    await this.start();
    await this.boss.createQueue(queue, options);
    // createQueue keeps the options of an existing queue: a changed policy is applied at the next start.
    // pg-boss refuses an update without any option.
    if (Object.keys(options).length > 0) {
      await this.boss.updateQueue(queue, options);
    }
    await this.boss.work<T>(
      queue,
      // While the queue holds jobs, the worker takes the next one at once instead of waiting for the next poll.
      { pollingIntervalSeconds: POLLING_INTERVAL_SECONDS, burstWhenBatchFull: true },
      async (jobs) => {
        await Promise.all(
          jobs.map(async (job) => {
            await handler(job);
          }),
        );
      },
    );
  }

  // Adds a job to a queue created by addWorker. Returns the job id.
  public async send(queue: string, data: object): Promise<string> {
    await this.start();
    const id = await this.boss.send(queue, data);
    if (id === null) {
      throw new Error(`Job not created on queue ${queue}`);
    }
    return id;
  }

  // Declares a scheduled job: `handler` runs at each occurrence of the cron expression (Paris time),
  // on one API instance only. Calling it again with another expression replaces the schedule.
  public async schedule(
    queue: string,
    cron: string,
    handler: () => Promise<void>,
    options: QueueOptions = {},
  ): Promise<void> {
    await this.addWorker(queue, options, handler);
    await this.boss.schedule(queue, cron, null, { tz: SCHEDULE_TIME_ZONE });
  }
}
