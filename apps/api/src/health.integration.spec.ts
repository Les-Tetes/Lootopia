// Integration test of GET /health against a real PostgreSQL server.
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`).
import { afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';

import { createTestEnvironment } from './config/testing/test-environment';
import { configureApp } from './configure-app';
import { DatabaseService } from './database/database.service';
import { readTestDatabaseUrl } from './database/testing/test-database-url';

import type { INestApplication } from '@nestjs/common';

// Imported once @nestjs/common is loaded: @nestjs/throttler (in AppModule) is a CommonJS package that
// requires the ES module @nestjs/common, which Jest refuses while it links the test's imports. Loading
// it may take a while on a cold cache: beforeAll waits for it with a longer timeout than a test.
const appModule = import('./app.module.js');

beforeAll(async () => {
  await appModule;
}, 30_000);

// Port 1 is never a PostgreSQL server: the connection is refused at once.
const UNREACHABLE_DATABASE_URL = 'postgresql://user:password@127.0.0.1:1/lootopia';

async function startApp(databaseUrl: string): Promise<INestApplication> {
  const environment = createTestEnvironment({ databaseUrl });
  const { AppModule } = await appModule;
  const moduleReference = await Test.createTestingModule({
    imports: [AppModule.forRoot(environment)],
  }).compile();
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
    app = await startApp(await readTestDatabaseUrl());

    const response = await getHealth(app);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'ok', database: 'up' });
  });

  it('is served at /health only, not under /api or /api/v1', async () => {
    app = await startApp(UNREACHABLE_DATABASE_URL);
    const baseUrl = await app.getUrl();

    const prefixed = await Promise.all(
      ['/api/health', '/api/v1/health'].map(async (path) => await fetch(`${baseUrl}${path}`)),
    );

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

  it('cancels a statement running longer than the statement timeout', async () => {
    app = await startApp(await readTestDatabaseUrl());
    const database = app.get(DatabaseService);

    await expect(database.query('SELECT pg_sleep(15)')).rejects.toThrow(
      'canceling statement due to statement timeout',
    );
  }, 20_000);
});
