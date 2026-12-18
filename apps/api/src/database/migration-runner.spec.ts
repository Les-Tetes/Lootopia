// Unit tests of the migration runner (P001-082) on a fake database client: order, rerun, checksum,
// rollback and the switch from Prisma Migrate. The integration test runs it on PostgreSQL.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { checksumOf, readMigrations, runMigrations } from './migration-runner';

import type { Migration } from './migration-runner';
import type { Pool } from 'pg';

interface FakeDatabase {
  pool: Pool;
  // Every statement received, in order.
  statements: string[];
  // Migrations recorded in migration_schema (name → checksum), committed ones only.
  recorded: Map<string, string>;
  released: () => boolean;
}

interface FakeOptions {
  recorded?: [string, string][];
  prismaHistory?: { name: string; finished: boolean }[];
}

// Answers the runner's queries from memory; a migration whose SQL contains FAIL throws.
function fakeDatabase({ recorded = [], prismaHistory }: FakeOptions = {}): FakeDatabase {
  const statements: string[] = [];
  const committed = new Map(recorded);
  let pendingRecord: [string, string] | undefined;
  let isReleased = false;
  const query = (sql: string, values: string[] = []): { rows: unknown[] } => {
    statements.push(sql.trim());
    if (sql.includes('FAIL')) {
      throw new Error('syntax error');
    }
    if (sql.startsWith('SELECT nom AS name')) {
      return { rows: [...committed].map(([name, checksum]) => ({ name, checksum })) };
    }
    if (sql.includes('to_regclass')) {
      return { rows: [{ present: prismaHistory !== undefined }] };
    }
    if (sql.includes('FROM _prisma_migrations')) {
      return { rows: prismaHistory ?? [] };
    }
    if (sql.startsWith('INSERT INTO migration_schema')) {
      pendingRecord = [values[0] ?? '', values[1] ?? ''];
      committed.set(...pendingRecord);
    }
    if (sql === 'ROLLBACK' && pendingRecord !== undefined) {
      committed.delete(pendingRecord[0]);
    }
    if (sql === 'BEGIN') {
      pendingRecord = undefined;
    }
    return { rows: [] };
  };
  const client = {
    query: async (sql: string, values?: string[]) => await Promise.resolve(query(sql, values)),
    release: () => {
      isReleased = true;
    },
  };
  const pool = { connect: async () => await Promise.resolve(client) } as unknown as Pool;
  return { pool, statements, recorded: committed, released: () => isReleased };
}

function migration(name: string, sql = `CREATE TABLE ${name} ()`): Migration {
  return { name, sql, checksum: checksumOf(sql) };
}

const FIRST = migration('0001_baseline');
const SECOND = migration('0002_second');

async function run(database: FakeDatabase, migrations: Migration[]): Promise<string[]> {
  return await runMigrations(database.pool, migrations, () => {
    // Progress messages are not asserted here.
  });
}

describe('checksumOf', () => {
  it('checksumOf_crlfAndLfLineEndings_sameChecksum', () => {
    expect(checksumOf('SELECT 1;\r\nSELECT 2;\r\n')).toBe(checksumOf('SELECT 1;\nSELECT 2;\n'));
  });

  it('checksumOf_differentContent_differentSha256', () => {
    expect(checksumOf('SELECT 1;')).not.toBe(checksumOf('SELECT 2;'));
    expect(checksumOf('SELECT 1;')).toMatch(/^[\da-f]{64}$/u);
  });
});

describe('readMigrations', () => {
  it('readMigrations_mixedFiles_returnsNumberedSqlFilesInNameOrder', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'migrations-'));
    try {
      await writeFile(path.join(directory, '0002_second.sql'), 'SELECT 2;');
      await writeFile(path.join(directory, '0001_first.sql'), 'SELECT 1;');
      await writeFile(path.join(directory, 'README.md'), 'not a migration');
      await writeFile(path.join(directory, '3_bad_name.sql'), 'SELECT 3;');

      const migrations = await readMigrations(directory);

      expect(migrations).toEqual([
        { name: '0001_first', sql: 'SELECT 1;', checksum: checksumOf('SELECT 1;') },
        { name: '0002_second', sql: 'SELECT 2;', checksum: checksumOf('SELECT 2;') },
      ]);
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});

describe('runMigrations', () => {
  it('runMigrations_emptyDatabase_appliesAllInOrderEachInItsTransaction', async () => {
    const database = fakeDatabase();

    const applied = await run(database, [FIRST, SECOND]);

    expect(applied).toEqual(['0001_baseline', '0002_second']);
    const transactions = database.statements.filter(
      (sql) => ['BEGIN', 'COMMIT'].includes(sql) || sql.startsWith('CREATE TABLE 000'),
    );
    expect(transactions).toEqual(['BEGIN', FIRST.sql, 'COMMIT', 'BEGIN', SECOND.sql, 'COMMIT']);
    expect([...database.recorded]).toEqual([
      [FIRST.name, FIRST.checksum],
      [SECOND.name, SECOND.checksum],
    ]);
  });

  it('runMigrations_someAlreadyApplied_runsOnlyThePendingOnes', async () => {
    const database = fakeDatabase({ recorded: [[FIRST.name, FIRST.checksum]] });

    const applied = await run(database, [FIRST, SECOND]);

    expect(applied).toEqual(['0002_second']);
    expect(database.statements).not.toContain(FIRST.sql);
  });

  it('runMigrations_allApplied_runsNothing', async () => {
    const database = fakeDatabase({
      recorded: [
        [FIRST.name, FIRST.checksum],
        [SECOND.name, SECOND.checksum],
      ],
    });

    await expect(run(database, [FIRST, SECOND])).resolves.toEqual([]);
    expect(database.statements).not.toContain('BEGIN');
  });

  it('runMigrations_appliedFileChanged_throwsAndAppliesNothing', async () => {
    const database = fakeDatabase({ recorded: [[FIRST.name, checksumOf('old content')]] });

    await expect(run(database, [FIRST, SECOND])).rejects.toThrow(
      'Migration 0001_baseline was changed or removed after it was applied',
    );
    expect(database.statements).not.toContain(SECOND.sql);
  });

  it('runMigrations_appliedFileRemoved_throws', async () => {
    const database = fakeDatabase({ recorded: [[FIRST.name, FIRST.checksum]] });

    await expect(run(database, [SECOND])).rejects.toThrow(
      'Migration 0001_baseline was changed or removed',
    );
  });
});

describe('runMigrations: failure', () => {
  it('runMigrations_failingMigration_rollsItBackAndStopsBeforeTheNext', async () => {
    const database = fakeDatabase();
    const failing = migration('0002_failing', 'FAIL');
    const third = migration('0003_third');

    await expect(run(database, [FIRST, failing, third])).rejects.toThrow('syntax error');

    expect(database.statements.slice(-4)).toEqual([
      'BEGIN',
      'FAIL',
      'ROLLBACK',
      'SELECT pg_advisory_unlock($1)',
    ]);
    expect([...database.recorded.keys()]).toEqual(['0001_baseline']);
  });

  it('runMigrations_failingMigration_releasesTheClient', async () => {
    const database = fakeDatabase();

    await expect(run(database, [migration('0001_failing', 'FAIL')])).rejects.toThrow();

    expect(database.released()).toBe(true);
  });

  it('runMigrations_always_holdsTheAdvisoryLockFirst', async () => {
    const database = fakeDatabase();

    await run(database, [FIRST]);

    expect(database.statements[0]).toBe('SELECT pg_advisory_lock($1)');
  });
});

describe('runMigrations: database migrated by Prisma', () => {
  const PRISMA_HISTORY = [
    { name: '20261215143945_init', finished: true },
    { name: '20261216105351_data_model', finished: true },
  ];

  it('runMigrations_matchingPrismaHistory_recordsTheBaselineWithoutRunningIt', async () => {
    const database = fakeDatabase({ prismaHistory: PRISMA_HISTORY });

    const applied = await run(database, [FIRST, SECOND]);

    expect(applied).toEqual(['0002_second']);
    expect(database.statements).not.toContain(FIRST.sql);
    expect(database.recorded.get(FIRST.name)).toBe(FIRST.checksum);
  });

  it('runMigrations_prismaHistoryWithAMissingMigration_throws', async () => {
    const database = fakeDatabase({ prismaHistory: PRISMA_HISTORY.slice(0, 1) });

    await expect(run(database, [FIRST])).rejects.toThrow(
      'The Prisma migrations of this database do not match 0001_baseline',
    );
    expect(database.statements).not.toContain(FIRST.sql);
  });

  it('runMigrations_prismaHistoryWithAFailedMigration_throws', async () => {
    const database = fakeDatabase({
      prismaHistory: [
        { name: '20261215143945_init', finished: true },
        { name: '20261216105351_data_model', finished: false },
      ],
    });

    await expect(run(database, [FIRST])).rejects.toThrow('do not match 0001_baseline');
  });

  it('runMigrations_baselineAlreadyRecorded_ignoresThePrismaHistory', async () => {
    const database = fakeDatabase({
      recorded: [[FIRST.name, FIRST.checksum]],
      prismaHistory: [],
    });

    await expect(run(database, [FIRST])).resolves.toEqual([]);
  });
});
