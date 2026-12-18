// Unit tests of the migration runner (P001-082) on a fake database client: order, rerun, checksum,
// rollback. The integration test runs it on PostgreSQL.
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
  // True when the client was released with the destroy flag.
  wasDestroyed: () => boolean;
  // Messages logged by the runner.
  logs: string[];
  // Number of 'error' listeners currently on the client, and a way to emit one.
  errorListenerCount: () => number;
  emitError: (error: Error) => void;
}

interface FakeOptions {
  recorded?: [string, string][];
  // Statements that fail whatever the migration, as when the connection is lost.
  failing?: string[];
  // Called with every statement received, before it is answered.
  onStatement?: (sql: string) => void;
}

// The 'error' listeners of a client, as an EventEmitter keeps them.
function errorEmitter(): {
  on: (event: string, listener: (error: Error) => void) => void;
  off: (event: string, listener: (error: Error) => void) => void;
  count: () => number;
  emit: (error: Error) => void;
} {
  const listeners = new Set<(error: Error) => void>();
  return {
    on: (_event, listener): void => {
      listeners.add(listener);
    },
    off: (_event, listener): void => {
      listeners.delete(listener);
    },
    count: (): number => listeners.size,
    emit: (error): void => {
      for (const listener of listeners) {
        listener(error);
      }
    },
  };
}

// Answers the runner's queries from memory; a migration whose SQL contains FAIL throws.
function fakeDatabase({
  recorded = [],
  failing = [],
  onStatement,
}: FakeOptions = {}): FakeDatabase {
  const statements: string[] = [];
  const committed = new Map(recorded);
  let pendingRecord: [string, string] | undefined;
  let isReleased = false;
  let isDestroyed = false;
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
    onStatement?.(sql);
    await (sql.includes('FAIL') ? Promise.reject(new Error('syntax error')) : Promise.resolve());
    if (failing.some((statement) => sql.startsWith(statement))) {
      throw new Error('Connection terminated');
    }
    if (!sql.startsWith('SELECT nom AS name')) {
      write(sql, values);
      return { rows: [] };
    }
    return { rows: [...committed].map(([name, checksum]) => ({ name, checksum })) };
  }
  const errors = errorEmitter();
  const client = {
    query,
    on: errors.on,
    off: errors.off,
    release: (shouldDestroy?: boolean): void => {
      isReleased = true;
      isDestroyed = shouldDestroy === true;
    },
  };
  const pool = {
    connect: jest.fn<() => Promise<typeof client>>().mockResolvedValue(client),
  } as unknown as Pool;
  return {
    pool,
    statements,
    recorded: committed,
    released: () => isReleased,
    wasDestroyed: () => isDestroyed,
    logs: [],
    errorListenerCount: errors.count,
    emitError: errors.emit,
  };
}

function migration(name: string, sql = `CREATE TABLE ${name} ()`): Migration {
  return { name, sql, checksum: checksumOf(sql) };
}

const FIRST = migration('0001_init');
const SECOND = migration('0002_second');

async function run(database: FakeDatabase, migrations: Migration[]): Promise<string[]> {
  return await runMigrations(database.pool, migrations, (message) => {
    database.logs.push(message);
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

    expect(applied).toEqual(['0001_init', '0002_second']);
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
      'Migration 0001_init was changed or removed after it was applied',
    );
    expect(database.statements).not.toContain(SECOND.sql);
  });

  it('runMigrations_appliedFileRemoved_throws', async () => {
    const database = fakeDatabase({ recorded: [[FIRST.name, FIRST.checksum]] });

    await expect(run(database, [SECOND])).rejects.toThrow(
      'Migration 0001_init was changed or removed',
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

  it('runMigrations_rollbackFails_reportsTheStatementErrorNotTheRollbackOne', async () => {
    const database = fakeDatabase({ failing: ['ROLLBACK'] });

    await expect(run(database, [migration('0001_failing', 'FAIL')])).rejects.toThrow(
      'syntax error',
    );
  });

  it('runMigrations_unlockFails_keepsTheMigrationError', async () => {
    const database = fakeDatabase({ failing: ['SELECT pg_advisory_unlock'] });

    await expect(run(database, [migration('0001_failing', 'FAIL')])).rejects.toThrow(
      'syntax error',
    );
    expect(database.released()).toBe(true);
  });

  it('runMigrations_unlockFailsAfterSuccess_stillSucceeds', async () => {
    const database = fakeDatabase({ failing: ['SELECT pg_advisory_unlock'] });

    await expect(run(database, [FIRST])).resolves.toEqual(['0001_init']);
    expect(database.wasDestroyed()).toBe(true);
  });

  it('runMigrations_pendingFileNumberedBeforeAnAppliedOne_throwsAndAppliesNothing', async () => {
    const database = fakeDatabase({ recorded: [[SECOND.name, SECOND.checksum]] });
    const other = migration('0001_other');

    await expect(run(database, [other, SECOND])).rejects.toThrow(
      'Migration 0001_other is numbered before 0002_second, already applied',
    );
    expect(database.statements).not.toContain('BEGIN');
  });
});

describe('runMigrations: broken connection', () => {
  it('runMigrations_rollbackFailsButUnlockWorks_destroysTheConnection', async () => {
    const database = fakeDatabase({ failing: ['ROLLBACK'] });

    await expect(run(database, [migration('0001_failing', 'FAIL')])).rejects.toThrow(
      'syntax error',
    );
    expect(database.wasDestroyed()).toBe(true);
    expect(database.logs).toEqual(['Cleanup step failed (Error)']);
  });

  it('runMigrations_lockFails_destroysTheConnection', async () => {
    const database = fakeDatabase({ failing: ['SELECT pg_advisory_lock'] });

    await expect(run(database, [FIRST])).rejects.toThrow('Connection terminated');
    expect(database.wasDestroyed()).toBe(true);
  });

  it('runMigrations_connectionLostDuringTheRun_logsTheClassOnlyAndDestroysTheConnection', async () => {
    // The listener is attached before the first statement: the emit must not throw.
    const database: FakeDatabase = fakeDatabase({
      onStatement: (sql) => {
        if (sql === 'BEGIN') {
          database.emitError(
            Object.assign(new Error('read ECONNRESET db.internal:5432'), { code: 'ECONNRESET' }),
          );
        }
      },
    });

    await run(database, [FIRST]);

    expect(database.logs).toContain('Database connection lost (Error ECONNRESET)');
    expect(database.logs.join(' ')).not.toContain('db.internal');
    expect(database.wasDestroyed()).toBe(true);
    expect(database.errorListenerCount()).toBe(0);
  });

  it('runMigrations_twoFilesWithTheSameNumber_throwsAndAppliesNothing', async () => {
    const database = fakeDatabase({ recorded: [[FIRST.name, FIRST.checksum]] });

    await expect(run(database, [FIRST, migration('0002_a'), migration('0002_b')])).rejects.toThrow(
      'Migrations 0002_a and 0002_b have the same number',
    );
    // Refused before any connection is used: no lock, no tracking table.
    expect(database.statements).toEqual([]);
  });

  it('runMigrations_always_holdsTheAdvisoryLockFirst', async () => {
    const database = fakeDatabase();

    await run(database, [FIRST]);

    expect(database.statements[0]).toBe('SELECT pg_advisory_lock($1)');
  });
});
