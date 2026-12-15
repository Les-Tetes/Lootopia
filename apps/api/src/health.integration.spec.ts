// Integration test of GET /api/health against a real PostgreSQL server.
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`).
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

import { afterEach, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';

import { AppModule } from './app.module';

import type { INestApplication } from '@nestjs/common';

// Port 1 is never a PostgreSQL server: the connection is refused at once.
const UNREACHABLE_DATABASE_URL = 'postgresql://user:password@127.0.0.1:1/lootopia';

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
  return databaseUrl;
}

async function startApp(databaseUrl: string): Promise<INestApplication> {
  const moduleReference = await Test.createTestingModule({
    imports: [AppModule.forRoot({ port: 0, databaseUrl })],
  }).compile();
  const app = moduleReference.createNestApplication();
  app.useLogger(false);
  app.setGlobalPrefix('api');
  await app.listen(0, '127.0.0.1');
  return app;
}

async function getHealth(app: INestApplication): Promise<Response> {
  return await fetch(`${await app.getUrl()}/api/health`);
}

describe('GET /api/health (integration)', () => {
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

  it('returns 503 when the database is unreachable', async () => {
    app = await startApp(UNREACHABLE_DATABASE_URL);

    const response = await getHealth(app);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ status: 'error', database: 'down' });
  });
});
