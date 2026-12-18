// Integration test of the pool of DatabaseService against a real PostgreSQL server.
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`).
import { afterEach, describe, expect, it } from '@jest/globals';

import { createTestEnvironment } from '../config/testing/test-environment';

import { DatabaseService } from './database.service';
import { readTestDatabaseUrl } from './testing/test-database-url';

// Services started by the current test, closed after it.
const started: DatabaseService[] = [];

async function startService(databasePoolMax: number): Promise<DatabaseService> {
  const service = new DatabaseService(
    createTestEnvironment({ databaseUrl: await readTestDatabaseUrl(), databasePoolMax }),
  );
  started.push(service);
  return service;
}

afterEach(async () => {
  await Promise.all(
    started.splice(0).map(async (service) => {
      await service.onModuleDestroy();
    }),
  );
});

describe('DatabaseService (integration)', () => {
  it('query_newConnection_runsWithTheSessionTimeouts', async () => {
    const database = await startService(2);

    const [row] = await database.query<{ statement: string; idle: string }>(
      `SELECT current_setting('statement_timeout') AS statement,
              current_setting('idle_in_transaction_session_timeout') AS idle`,
    );

    expect(row).toEqual({ statement: '10s', idle: '15s' });
  });

  it('isDatabaseReachable_poolFullyBusy_stillAnswersOnItsOwnConnection', async () => {
    const database = await startService(1);
    // The only connection of the pool stays in use for a second.
    const busy = database.transaction(async (transaction) => {
      await transaction.query('SELECT pg_sleep(1)');
    });
    // Let the transaction take its connection.
    await new Promise((resolve) => setTimeout(resolve, 100));

    await expect(database.isDatabaseReachable()).resolves.toBe(true);
    await busy;
  });
});
