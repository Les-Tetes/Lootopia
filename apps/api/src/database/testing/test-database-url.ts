// URL of the database of the integration tests: DATABASE_URL from the environment (CI) or from
// apps/api/.env (`docker compose up -d`, `npm run build`, then `npm run db:migrate`).
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

import { isLocalDatabaseUrl } from './local-database-url';

export async function readTestDatabaseUrl(): Promise<string> {
  let url = process.env['DATABASE_URL'];
  if (url === undefined || url === '') {
    try {
      url = parseEnv(await readFile('apps/api/.env', 'utf8'))['DATABASE_URL'];
    } catch {
      // No .env file: the error below explains what to do.
    }
  }
  if (url === undefined || url === '') {
    throw new Error(
      'DATABASE_URL is required: start `docker compose up -d` and create apps/api/.env.',
    );
  }
  // These tests write to the database: never against a remote (shared) server.
  if (!isLocalDatabaseUrl(url)) {
    throw new Error(
      'DATABASE_URL must point to a local database (localhost) to run the integration tests.',
    );
  }
  return url;
}
