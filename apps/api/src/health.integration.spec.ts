// Integration test of GET /health against a real PostgreSQL server.
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`).
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

import { afterEach, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';

import { AppModule } from './app.module';
import { validateEnvironment } from './config/environment';
import { configureApp } from './configure-app';
import { JobQueueService } from './jobs/job-queue.service';
import { PrismaService } from './prisma/prisma.service';

import type { INestApplication } from '@nestjs/common';

// Port 1 is never a PostgreSQL server: the connection is refused at once.
const UNREACHABLE_DATABASE_URL = 'postgresql://user:password@127.0.0.1:1/lootopia';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

async function readDatabaseUrl(): Promise<string> {
  let databaseUrl = process.env['DATABASE_URL'];
  if (databaseUrl === undefined || databaseUrl === '') {
    try {
      databaseUrl = parseEnv(await readFile('apps/api/.env', 'utf8'))['DATABASE_URL'];
    } catch {
      // No .env file: the error below explains what to do.
    }
  }
  if (databaseUrl === undefined || databaseUrl === '') {
    throw new Error('DATABASE_URL is required: start `docker compose up -d` and create apps/api/.env.');
  }
  // These tests write to the database: never run them against a remote (shared) server.
  if (!LOCAL_HOSTS.has(new URL(databaseUrl).hostname)) {
    throw new Error('DATABASE_URL must point to a local database (localhost) to run the integration tests.');
  }
  return databaseUrl;
}

async function startApp(databaseUrl: string): Promise<INestApplication> {
  const environment = { ...validateEnvironment({ DATABASE_URL: databaseUrl }), port: 0 };
  // The job queue is tested in mail.integration.spec.ts; pg-boss could not start on the unreachable database.
  const moduleReference = await Test.createTestingModule({
    imports: [AppModule.forRoot(environment)],
  })
    .overrideProvider(JobQueueService)
    .useValue({ addWorker: async () => { await Promise.resolve(); } })
    .compile();
  const app = moduleReference.createNestApplication();
  app.useLogger(false);
  configureApp(app, environment);
  await app.listen(0, '127.0.0.1');
  return app;
}

async function getHealth(app: INestApplication): Promise<Response> {
  return await fetch(`${await app.getUrl()}/health`);
}

describe('GET /health (integration)', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('returns 200 when the database is reachable', async () => {
    app = await startApp(await readDatabaseUrl());

    const response = await getHealth(app);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'ok', database: 'up' });
  });

  it('is served at /health only, not under /api or /api/v1', async () => {
    app = await startApp(UNREACHABLE_DATABASE_URL);
    const baseUrl = await app.getUrl();

    const prefixed = await Promise.all(['/api/health', '/api/v1/health'].map(async (path) => await fetch(`${baseUrl}${path}`)));

    expect(prefixed.map((response) => response.status)).toEqual([404, 404]);
  });

  it('returns a 503 problem when the database is unreachable', async () => {
    app = await startApp(UNREACHABLE_DATABASE_URL);

    const response = await getHealth(app);

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    await expect(response.json()).resolves.toEqual({
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
      detail: 'The database is unreachable.',
      instance: '/health',
      code: 'DATABASE_UNAVAILABLE',
    });
  });

  it('stores a UUID identifier and a time zone aware date (schema contract)', async () => {
    app = await startApp(await readDatabaseUrl());
    const prisma = app.get(PrismaService);

    const created = await prisma.schemaVersion.create({ data: { label: 'integration-test' } });
    try {
      expect(created.id).toMatch(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/u);
      const columns = await prisma.$queryRaw<{ data_type: string }[]>`
        SELECT data_type FROM information_schema.columns
        WHERE table_name = 'version_schema' AND column_name = 'cree_le'`;
      expect(columns[0]?.data_type).toBe('timestamp with time zone');
    } finally {
      await prisma.schemaVersion.delete({ where: { id: created.id } });
    }
  });

  it('cancels a statement running longer than the statement timeout', async () => {
    app = await startApp(await readDatabaseUrl());
    const prisma = app.get(PrismaService);

    await expect(prisma.$queryRaw`SELECT pg_sleep(15)`).rejects.toThrow();
  }, 20_000);
});
