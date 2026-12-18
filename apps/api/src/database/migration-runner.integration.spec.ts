// Integration test of the migration runner on PostgreSQL (P001-082). Each test works in its own
// schema (search_path), dropped afterwards: the migrated public schema of the other tests is not touched.
import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { afterEach, describe, expect, it } from '@jest/globals';
import { Pool } from 'pg';

import { checksumOf, readMigrations, runMigrations } from './migration-runner';
import { readTestDatabaseUrl } from './testing/test-database-url';

import type { Migration } from './migration-runner';

const MIGRATIONS_DIRECTORY = path.resolve('apps/api/migrations');

interface SchemaPool {
  pool: Pool;
  schema: string;
}

const opened: SchemaPool[] = [];

// A pool whose connections create their tables in a new, empty schema.
async function poolOnNewSchema(): Promise<Pool> {
  const schema = `migration_test_${randomUUID().replaceAll('-', '')}`;
  const pool = new Pool({
    connectionString: await readTestDatabaseUrl(),
    max: 1,
    options: `-c search_path=${schema}`,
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
