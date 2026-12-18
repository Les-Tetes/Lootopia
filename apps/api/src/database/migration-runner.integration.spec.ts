// Integration test of the migration runner on PostgreSQL (P001-082). Each test works in its own
// schema (search_path), dropped afterwards: the migrated public schema of the other tests is not touched.
import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { afterEach, describe, expect, it } from '@jest/globals';
import { Pool } from 'pg';

import { MIGRATION_LOCK_KEY, checksumOf, readMigrations, runMigrations } from './migration-runner';
import { readTestDatabaseUrl } from './testing/test-database-url';

import type { Migration } from './migration-runner';
import type { PoolConfig } from 'pg';

const MIGRATIONS_DIRECTORY = path.resolve('apps/api/migrations');

interface SchemaPool {
  pool: Pool;
  schema: string;
}

const opened: SchemaPool[] = [];

// A pool whose connections create their tables in a new, empty schema.
async function poolOnNewSchema(extra: Partial<PoolConfig> = {}): Promise<Pool> {
  const schema = `migration_test_${randomUUID().replaceAll('-', '')}`;
  const pool = new Pool({
    connectionString: await readTestDatabaseUrl(),
    max: 1,
    options: `-c search_path=${schema}`,
    ...extra,
  });
  await pool.query(`CREATE SCHEMA ${schema}`);
  opened.push({ pool, schema });
  return pool;
}

function migration(name: string, sql: string): Migration {
  return { name, sql, checksum: checksumOf(sql) };
}

async function run(pool: Pool, migrations: Migration[]): Promise<string[]> {
  return await runMigrations(pool, migrations, () => {
    // Progress messages are not asserted here.
  });
}

async function tableNames(pool: Pool): Promise<string[]> {
  const { rows } = await pool.query<{ name: string }>(
    'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() ORDER BY 1',
  );
  return rows.map((row) => row.name);
}

afterEach(async () => {
  for (const { pool, schema } of opened.splice(0)) {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  }
});

// Waits for a statement containing the marker to run, then terminates its backend (a server restart).
async function killBackendRunning(marker: string, admin: Pool): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const { rows } = await admin.query<{ killed: boolean }>(
      `SELECT pg_terminate_backend(pid) AS killed FROM pg_stat_activity
       WHERE query LIKE $1 AND pid <> pg_backend_pid()`,
      [`%${marker}%`],
    );
    if (rows.length > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The migration never started.');
}

describe('runMigrations on PostgreSQL', () => {
  it('runMigrations_emptySchema_appliesTheRepositoryMigrationsThenNothingOnRerun', async () => {
    const pool = await poolOnNewSchema();
    const migrations = await readMigrations(MIGRATIONS_DIRECTORY);

    const first = await run(pool, migrations);
    const second = await run(pool, migrations);

    expect(first).toEqual(migrations.map((file) => file.name));
    expect(second).toEqual([]);
    expect(await tableNames(pool)).toContain('utilisateur');
    const { rows } = await pool.query<{ name: string; checksum: string }>(
      'SELECT nom AS name, empreinte AS checksum FROM migration_schema ORDER BY nom',
    );
    expect(rows).toEqual(migrations.map(({ name, checksum }) => ({ name, checksum })));
  });

  it('runMigrations_failingMigration_leavesNothingOfItAndKeepsThePreviousOnes', async () => {
    const pool = await poolOnNewSchema();
    const failing = migration(
      '0002_failing',
      'CREATE TABLE half_done (id int); INSERT INTO missing_table VALUES (1);',
    );

    await expect(
      run(pool, [migration('0001_first', 'CREATE TABLE first_table (id int);'), failing]),
    ).rejects.toThrow('relation "missing_table" does not exist');

    expect(await tableNames(pool)).toEqual(['first_table', 'migration_schema']);
  });

  it('runMigrations_appliedFileChanged_refusesToRun', async () => {
    const pool = await poolOnNewSchema();
    await run(pool, [migration('0001_first', 'CREATE TABLE first_table (id int);')]);

    await expect(
      run(pool, [migration('0001_first', 'CREATE TABLE first_table (id bigint);')]),
    ).rejects.toThrow('Migration 0001_first was changed or removed after it was applied');
  });
});

describe('runMigrations on PostgreSQL: connection problems', () => {
  it('runMigrations_backendKilledMidRun_rejectsLogsTheClassAndFreesTheLock', async () => {
    const pool = await poolOnNewSchema();
    const admin = await poolOnNewSchema();
    const errors: string[] = [];
    const sleeping = migration('0001_sleep', 'SELECT pg_sleep(30); -- killed-by-test');

    const running = runMigrations(
      pool,
      [sleeping],
      () => {
        // Progress messages are not asserted here.
      },
      (message) => {
        errors.push(message);
      },
    );
    const outcome = expect(running).rejects.toThrow();
    await killBackendRunning('killed-by-test', admin);
    await outcome;

    expect(errors.join(' ')).toContain('Database connection lost');
    expect(pool.totalCount).toBe(0);
    // The killed run's lock is gone: another run takes it at once.
    const next = await poolOnNewSchema({ lock_timeout: 2000 });
    await expect(
      run(next, [migration('0001_ok', 'CREATE TABLE ok_table (id int);')]),
    ).resolves.toEqual(['0001_ok']);
  });

  it('runMigrations_lockHeldByAnotherRunner_givesUpAfterTheLockTimeout', async () => {
    const holder = await poolOnNewSchema();
    await holder.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    const waiting = await poolOnNewSchema({ lock_timeout: 300 });

    await expect(run(waiting, [migration('0001_ok', 'SELECT 1;')])).rejects.toThrow('lock timeout');

    await holder.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
  });
});
