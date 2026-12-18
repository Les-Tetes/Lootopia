// Unit tests of the migration runner (P001-082) on a fake database client: order, rerun, checksum,
// rollback and the switch from Prisma Migrate. The integration test runs it on PostgreSQL.
import path from 'node:path';

import { describe, expect, it, jest } from '@jest/globals';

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
  prismaHistory?: { name: string; checksum: string; finished: boolean }[];
}

// Answers the runner's queries from memory; a migration whose SQL contains FAIL throws.
function fakeDatabase({ recorded = [], prismaHistory }: FakeOptions = {}): FakeDatabase {
  const statements: string[] = [];
  const committed = new Map(recorded);
  let pendingRecord: [string, string] | undefined;
  let isReleased = false;
  // Rows answered to a read, undefined for a write.
  function rowsRead(sql: string): unknown[] | undefined {
    if (sql.startsWith('SELECT nom AS name')) {
      return [...committed].map(([name, checksum]) => ({ name, checksum }));
    }
    if (sql.includes('to_regclass')) {
      return [{ present: prismaHistory !== undefined }];
    }
    if (sql.includes('FROM _prisma_migrations')) {
      return prismaHistory ?? [];
    }
    return undefined;
  }
  function write(sql: string, values: string[]): void {
    if (sql.startsWith('INSERT INTO migration_schema')) {
      pendingRecord = [values[0] ?? '', values[1] ?? ''];
      committed.set(...pendingRecord);
    } else if (sql === 'ROLLBACK' && pendingRecord !== undefined) {
      committed.delete(pendingRecord[0]);
    } else if (sql === 'BEGIN') {
      pendingRecord = undefined;
    }
  }
  async function query(sql: string, values: string[] = []): Promise<{ rows: unknown[] }> {
    statements.push(sql.trim());
    await (sql.includes('FAIL') ? Promise.reject(new Error('syntax error')) : Promise.resolve());
    const rows = rowsRead(sql);
    if (rows === undefined) {
      write(sql, values);
    }
    return { rows: rows ?? [] };
  }
  const client = {
    query,
    release: (): void => {
      isReleased = true;
    },
  };
  const pool = {
    connect: jest.fn<() => Promise<typeof client>>().mockResolvedValue(client),
  } as unknown as Pool;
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
  it('readMigrations_sqlFilesAndAReadme_returnsTheSqlFilesInNameOrder', async () => {
    // Jest runs from the repository root.
    const directory = path.resolve('apps/api/src/database/testing/migrations-fixture');

    const migrations = await readMigrations(directory);

    // The content is compared through its checksum: a Windows checkout may end its lines with CRLF.
    expect(migrations.map(({ name, checksum }) => ({ name, checksum }))).toEqual([
      { name: '0001_first', checksum: checksumOf('SELECT 1;\n') },
      { name: '0002_second', checksum: checksumOf('SELECT 2;\n') },
    ]);
  });
});

describe('readMigrations: misnamed file', () => {
  it('readMigrations_misnamedSqlFile_throwsInsteadOfSkippingIt', async () => {
    const directory = path.resolve('apps/api/src/database/testing/migrations-fixture-misnamed');

    await expect(readMigrations(directory)).rejects.toThrow(
      'Migration file 004_Bad_name.sql is misnamed',
    );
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
    expect(database.recorded).toEqual(new Map([[FIRST.name, FIRST.checksum]]));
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
  // Checksums Prisma recorded for the final files (LF checkout).
  const INIT = {
    name: '20261215143945_init',
    checksum: 'ac6dc38fdd4d3c9539edaab201d9de586147068019ca519cd7e11b187bd9f1f5',
    finished: true,
  };
  const DATA_MODEL = {
    name: '20261216105351_data_model',
    checksum: '58676f5a1eb30e73bf2c423348f30b52ce8127bd63f597e3c51176a8e1a77679',
    finished: true,
  };
  const PRISMA_HISTORY = [INIT, DATA_MODEL];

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
      prismaHistory: [INIT, { ...DATA_MODEL, finished: false }],
    });

    await expect(run(database, [FIRST])).rejects.toThrow('do not match 0001_baseline');
  });

  it('runMigrations_prismaHistoryFromAnotherVersionOfTheFiles_throws', async () => {
    const database = fakeDatabase({
      prismaHistory: [INIT, { ...DATA_MODEL, checksum: checksumOf('draft of the data model') }],
    });

    await expect(run(database, [FIRST])).rejects.toThrow('do not match 0001_baseline');
    expect(database.recorded.size).toBe(0);
  });

  it('runMigrations_prismaHistoryFromAWindowsCheckout_recordsTheBaseline', async () => {
    const database = fakeDatabase({
      prismaHistory: [
        { ...INIT, checksum: '3892f4d82841954b13cfa22c8ecae9a10fc8952f1a1400068b9f268f67ff87be' },
        {
          ...DATA_MODEL,
          checksum: 'ae89cb13245ca12c7b635692a6c2306c615153dd843078d56f625696bcf670e2',
        },
      ],
    });

    await expect(run(database, [FIRST])).resolves.toEqual([]);
    expect(database.recorded.get(FIRST.name)).toBe(FIRST.checksum);
  });

  it('runMigrations_baselineAlreadyRecorded_ignoresThePrismaHistory', async () => {
    const database = fakeDatabase({
      recorded: [[FIRST.name, FIRST.checksum]],
      prismaHistory: [],
    });

    await expect(run(database, [FIRST])).resolves.toEqual([]);
  });
});
