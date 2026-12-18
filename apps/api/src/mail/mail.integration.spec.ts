// Integration test of the e-mails and the job queue against a real PostgreSQL server and a real Mailpit.
// Needs DATABASE_URL (local database) and the Mailpit of compose.yaml: from the environment (CI) or from
// apps/api/.env. SMTP_HOST/SMTP_PORT give the SMTP server of Mailpit, MAILPIT_URL its web API.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { PgBoss } from 'pg-boss';

import { validateEnvironment } from '../config/environment';
import { JOB_QUEUE_SCHEMA, JobQueueService } from '../jobs/job-queue.service';
import { isLocalDatabaseUrl } from '../prisma/testing/local-database-url';

import { htmlLayout } from './mail-message';
import { MAIL_QUEUE, MAIL_RETRY_POLICY, MailService } from './mail.service';

import type { Environment } from '../config/environment';
import type { MailMessage } from './mail-message';
import type { MailRetryPolicy } from './mail.service';
import type { INestApplication, LoggerService } from '@nestjs/common';
import type { JobWithMetadata } from 'pg-boss';

// Imported once @nestjs/common is loaded: @nestjs/throttler (in AppModule) is a CommonJS package that
// requires the ES module @nestjs/common, which Jest refuses while it links the test's imports.
const appModule = import('../app.module.js');

// A schema of its own: the workers of other test files never take these jobs.
const SCHEMA = `pgboss_test_${String(process.pid)}`;
// Two retries without delay, so that the failure test ends in a few seconds.
const FAST_RETRY_POLICY: MailRetryPolicy = { retryLimit: 2, retryDelay: 0, retryBackoff: false };
const WAIT_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 250;
const SENDER = 'no-reply@lootopia.test';

interface MailpitSearch {
  messages: { ID: string }[];
}

interface MailpitMessage {
  Subject: string;
  Text: string;
  HTML: string;
  From: { Address: string };
}

// Keeps every log line, to check that no e-mail address appears in clear.
class RecordingLogger implements LoggerService {
  public readonly lines: string[] = [];

  public log(message: unknown): void {
    this.lines.push(String(message));
  }

  public error(message: unknown): void {
    this.lines.push(String(message));
  }

  public warn(message: unknown): void {
    this.lines.push(String(message));
  }
}

async function readVariables(): Promise<NodeJS.ProcessEnv> {
  let fileVariables: NodeJS.ProcessEnv = {};
  try {
    fileVariables = parseEnv(await readFile('apps/api/.env', 'utf8'));
  } catch {
    // No .env file: the environment (CI) gives the variables.
  }
  // The origins and the token secret are required by the configuration but unused here.
  return {
    PWA_ORIGIN: 'http://localhost:5173',
    MAP_TILE_ORIGIN: 'https://tile.openstreetmap.org',
    // Test value only, never used to sign a real token.
    JWT_SECRET: 'test-secret-of-at-least-32-chars!',
    ...fileVariables,
    ...process.env,
  };
}

function localEnvironment(variables: NodeJS.ProcessEnv): Environment {
  const environment = validateEnvironment(variables);
  // These tests write to the database: never run them against a remote (shared) server.
  if (!isLocalDatabaseUrl(environment.databaseUrl)) {
    throw new Error(
      'DATABASE_URL must point to a local database (localhost) to run the integration tests.',
    );
  }
  return environment;
}

async function startApp(
  environment: Environment,
  logger: LoggerService,
): Promise<INestApplication> {
  const { AppModule } = await appModule;
  const moduleReference = await Test.createTestingModule({
    imports: [AppModule.forRoot(environment)],
  })
    .overrideProvider(JOB_QUEUE_SCHEMA)
    .useValue(SCHEMA)
    .overrideProvider(MAIL_RETRY_POLICY)
    .useValue(FAST_RETRY_POLICY)
    .compile();
  const app = moduleReference.createNestApplication();
  app.useLogger(logger);
  await app.init();
  return app;
}

async function waitFor<T>(check: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await check();
    if (result !== undefined) {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Nothing after ${String(WAIT_TIMEOUT_MS)} ms`);
}

function frenchMessage(to: string): MailMessage {
  return {
    to,
    subject: 'Votre chasse commence bientôt',
    text: 'Bonjour,\n\nVotre chasse commence demain à 10 h.\n\nL’équipe Lootopia',
    html: htmlLayout(
      'Votre chasse commence bientôt',
      '<p>Bonjour,</p><p>Votre chasse commence demain à 10 h.</p>',
    ),
  };
}

function uniqueAddress(): string {
  return `joueur-${randomUUID()}@example.org`;
}

async function findMailpitMessage(mailpitUrl: string, to: string): Promise<string | undefined> {
  const query = encodeURIComponent(`to:"${to}"`);
  const response = await fetch(`${mailpitUrl}/api/v1/search?query=${query}`);
  const search = (await response.json()) as MailpitSearch;
  return search.messages[0]?.ID;
}

async function startInspector(databaseUrl: string): Promise<PgBoss> {
  const inspector = new PgBoss({
    connectionString: databaseUrl,
    schema: SCHEMA,
    supervise: false,
    schedule: false,
  });
  await inspector.start();
  return inspector;
}

// Reads a message of Mailpit, then deletes it so that the inbox stays small.
async function takeMailpitMessage(mailpitUrl: string, id: string): Promise<MailpitMessage> {
  const response = await fetch(`${mailpitUrl}/api/v1/message/${id}`);
  const message = (await response.json()) as MailpitMessage;
  await fetch(`${mailpitUrl}/api/v1/messages`, {
    method: 'DELETE',
    body: JSON.stringify({ IDs: [id] }),
  });
  return message;
}

async function waitForFailedJob(
  inspector: PgBoss,
  jobId: string,
): Promise<JobWithMetadata<unknown>> {
  return await waitFor(async () => {
    const [found] = await inspector.findJobs(MAIL_QUEUE, { id: jobId });
    return found?.state === 'failed' ? found : undefined;
  });
}

describe('e-mails and job queue (integration)', () => {
  let variables: NodeJS.ProcessEnv;
  let mailpitUrl: string;
  // Reads the jobs and schedules that the API wrote.
  let inspector: PgBoss;
  let app: INestApplication | undefined;

  beforeAll(async () => {
    variables = { ...(await readVariables()), MAIL_FROM: `Lootopia <${SENDER}>` };
    mailpitUrl = variables['MAILPIT_URL'] ?? 'http://localhost:8025';
    inspector = await startInspector(localEnvironment(variables).databaseUrl);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  afterAll(async () => {
    await inspector.getDb().executeSql(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await inspector.stop({ graceful: false });
  });

  it('delivers a queued e-mail to Mailpit, in French with a text and an HTML version', async () => {
    const logger = new RecordingLogger();
    app = await startApp(localEnvironment(variables), logger);
    const to = uniqueAddress();

    await app.get(MailService).send(frenchMessage(to));
    const id = await waitFor(async () => await findMailpitMessage(mailpitUrl, to));
    const message = await takeMailpitMessage(mailpitUrl, id);

    expect(message.Subject).toBe('Votre chasse commence bientôt');
    expect(message.From.Address).toBe(SENDER);
    expect(message.Text).toContain('Votre chasse commence demain à 10 h.');
    expect(message.HTML).toContain('<html lang="fr">');
    expect(logger.lines.join('\n')).not.toContain(to);
    expect(logger.lines.join('\n')).not.toContain('@example.org');
  }, 40_000);

  it('retries a failed SMTP sending, then leaves the job failed after the retry limit', async () => {
    const logger = new RecordingLogger();
    // Port 1 is never an SMTP server: the connection is refused at once.
    app = await startApp(
      localEnvironment({ ...variables, SMTP_HOST: '127.0.0.1', SMTP_PORT: '1' }),
      logger,
    );
    const to = uniqueAddress();

    const jobId = await app.get(MailService).send(frenchMessage(to));
    const job = await waitForFailedJob(inspector, jobId);

    expect(job.retryCount).toBe(2);
    expect(job.deleteAfterSeconds).toBe(86_400);
    // The job output keeps the error of the last attempt: only its description, never the recipient address.
    expect(job.output).toMatchObject({ message: expect.stringMatching(/^E-mail not sent \(/u) });
    expect(JSON.stringify(job.output)).not.toContain('@example.org');
    expect(logger.lines.filter((line) => line.includes('not sent'))).toHaveLength(3);
    expect(logger.lines.join('\n')).not.toContain(to);
    expect(logger.lines.join('\n')).not.toContain('@example.org');
  }, 40_000);

  it('declares a scheduled job with its cron expression, in Paris time', async () => {
    app = await startApp(localEnvironment(variables), new RecordingLogger());

    await app.get(JobQueueService).schedule('integration-test-cron', '0 3 * * *', async () => {
      await Promise.resolve();
    });
    const schedules = await inspector.getSchedules('integration-test-cron');

    expect(schedules.map(({ cron, timezone }) => ({ cron, timezone }))).toEqual([
      { cron: '0 3 * * *', timezone: 'Europe/Paris' },
    ]);
  }, 40_000);
});
