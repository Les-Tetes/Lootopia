/*
Applies the numbered SQL migrations of apps/api/migrations (cahier § 8.9): in name order, each one in
its own transaction, recorded with its checksum in the table migration_schema. An applied file is never
run again; an applied file changed afterwards stops the run (fix it with a new migration instead).
Until the first production deployment, the schema is the single file 0001_init.sql, edited in place
(local databases are recreated); the tracking and checksums matter from that deployment on.
*/
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import type { Pool, PoolClient } from 'pg';

export interface Migration {
  name: string;
  sql: string;
  checksum: string;
}

// 0001_init.sql, 0002_add_index.sql...: four digits, then lowercase words.
const MIGRATION_FILE = /^\d{4}_[\da-z_]+\.sql$/u;

// One runner at a time per database (two deployments started together): any constant key works.
export const MIGRATION_LOCK_KEY = 8_216_082;

const CREATE_TRACKING_TABLE = `
  CREATE TABLE IF NOT EXISTS migration_schema (
    nom text PRIMARY KEY,
    empreinte char(64) NOT NULL,
    date_application timestamptz NOT NULL DEFAULT now()
  )`;

// SHA-256 of the file, line endings normalized: a Windows checkout (CRLF) has the same checksum.
export function checksumOf(sql: string): string {
  return createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
}

// The names start with four digits: comparing them as plain strings gives the numeric order.
function compareNames(first: string, second: string): number {
  if (first === second) {
    return 0;
  }
  return first < second ? -1 : 1;
}

// The migrations folder shipped with the script (dist/database/migrate.js or src/database/...):
// apps/api/migrations, whatever the current directory. A `migrations` folder elsewhere is never run.
export function migrationsDirectoryOf(scriptPath: string): string {
  return path.resolve(path.dirname(scriptPath), '..', '..', 'migrations');
}

// Comments, then quoted strings and dollar-quoted bodies (PL/pgSQL BEGIN ... END), hide no statement.
// A guard against a mistake in a file of the team, not a SQL parser.
const COMMENT = /--[^\n]*|\/\*[\s\S]*?\*\//gu;
const QUOTED = /'(?:[^']|'')*'|\$(\w*)\$[\s\S]*?\$\1\$/gu;
// Statements that end or open a transaction (or need to run outside one) would break the
// transaction of the runner: what ran before them stays committed, the file is not recorded.
const TRANSACTION_STATEMENT =
  /(?:^|;)\s*(?:begin|commit|rollback|end|abort|(?:start|prepare)\s+transaction)\b/iu;
const CONCURRENTLY = /\bconcurrently\b/iu;

export function hasTransactionControl(sql: string): boolean {
  const statements = sql.replaceAll(COMMENT, ' ').replaceAll(QUOTED, ' ');
  return TRANSACTION_STATEMENT.test(statements) || CONCURRENTLY.test(statements);
}

export async function readMigrations(directory: string): Promise<Migration[]> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- migrations directory of the repository, no user input
  const entries = await readdir(directory);
  // A misnamed SQL file would never run, silently: it stops the run instead.
  const misnamed = entries.find((file) => file.endsWith('.sql') && !MIGRATION_FILE.test(file));
  if (misnamed !== undefined) {
    throw new Error(
      `Migration file ${misnamed} is misnamed: expected four digits, an underscore, lowercase words (0004_add_index.sql).`,
    );
  }
  const files = entries.filter((file) => MIGRATION_FILE.test(file)).toSorted(compareNames);
  const migrations = await Promise.all(
    files.map(async (file) => {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- file name listed above and matching MIGRATION_FILE
      const sql = await readFile(path.join(directory, file), 'utf8');
      return { name: file.slice(0, -'.sql'.length), sql, checksum: checksumOf(sql) };
    }),
  );
  const uncontained = migrations.find((migration) => hasTransactionControl(migration.sql));
  if (uncontained !== undefined) {
    throw new Error(
      `Migration ${uncontained.name} controls its own transaction (BEGIN, COMMIT, ROLLBACK or CONCURRENTLY): the runner already runs each file in one transaction.`,
    );
  }
  return migrations;
}

/*
How a failure of `db:migrate` is printed. An error of the runner itself (no code) says what to fix.
A server error prints its class and SQLSTATE code; only a class 42 error of a migration (syntax error,
unknown table or column) adds its message, which names objects of the file, never a row value. A
connection or authentication error (classes 08, 28, 3D...) never prints its message: it can name the
host, the user or the database.
*/
export function describeFailure(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'unknown error';
  }
  const { code, severity } = error as { code?: unknown; severity?: unknown };
  if (typeof code !== 'string') {
    return `${error.name}: ${error.message}`;
  }
  const label = `${error.name} ${code}`;
  return severity === 'ERROR' && code.startsWith('42') ? `${label}: ${error.message}` : label;
}

async function appliedChecksums(client: PoolClient): Promise<Map<string, string>> {
  const { rows } = await client.query<{ name: string; checksum: string }>(
    'SELECT nom AS name, empreinte AS checksum FROM migration_schema',
  );
  return new Map(rows.map((row) => [row.name, row.checksum]));
}

async function record(client: PoolClient, migration: Migration): Promise<void> {
  await client.query('INSERT INTO migration_schema (nom, empreinte) VALUES ($1, $2)', [
    migration.name,
    migration.checksum,
  ]);
}

// Every recorded migration must still exist with the same content.
function checkApplied(migrations: Migration[], applied: Map<string, string>): void {
  const byName = new Map(migrations.map((migration) => [migration.name, migration.checksum]));
  for (const [name, checksum] of applied) {
    if (byName.get(name) !== checksum) {
      throw new Error(
        `Migration ${name} was changed or removed after it was applied: write a new migration instead.`,
      );
    }
  }
}

// Two files with the same number (two branches adding the next one) would run in the alphabetical
// order of their suffixes: the run stops before any connection is opened. A file already applied
// cannot be renamed (its name is recorded), so the one not yet applied takes the next number.
function checkNumbers(migrations: Migration[]): void {
  const owners = new Map<string, string>();
  for (const { name } of migrations) {
    const number = name.slice(0, 4);
    const owner = owners.get(number);
    if (owner !== undefined) {
      throw new Error(
        `Migrations ${owner} and ${name} have the same number: rename the one not yet applied to the next number (an applied file cannot be renamed).`,
      );
    }
    owners.set(number, name);
  }
}

// A number below an applied one would run in a different order than on a fresh database: it stops the run.
function checkOrder(migrations: Migration[], applied: Map<string, string>): void {
  let last: string | undefined;
  for (const name of applied.keys()) {
    if (last === undefined || compareNames(name, last) > 0) {
      last = name;
    }
  }
  const late = migrations.find(
    (migration) =>
      last !== undefined && !applied.has(migration.name) && compareNames(migration.name, last) < 0,
  );
  if (late !== undefined) {
    throw new Error(
      `Migration ${late.name} is numbered before ${String(last)}, already applied: give it the next number.`,
    );
  }
}

// What one run knows about its connection: a cleanup step that fails (or a lost connection) marks it
// broken, so it is destroyed instead of going back to the pool.
interface Run {
  client: PoolClient;
  logError: (message: string) => void;
  markBroken: () => void;
}

// The class and the code of an error (ECONNRESET, 57P01...), never its message: it can name the host.
function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'unknown error';
  }
  const { code } = error as { code?: unknown };
  return typeof code === 'string' ? `${error.name} ${code}` : error.name;
}

// Runs a cleanup step whose failure must not hide the error being reported.
async function cleanup(run: Run, step: string, values?: unknown[]): Promise<void> {
  try {
    await run.client.query(step, values);
  } catch (error: unknown) {
    run.markBroken();
    run.logError(`Cleanup step failed (${describeError(error)})`);
  }
}

async function apply(run: Run, migration: Migration): Promise<void> {
  const { client } = run;
  await client.query('BEGIN');
  try {
    await client.query(migration.sql);
    await record(client, migration);
    await client.query('COMMIT');
  } catch (error: unknown) {
    // A broken connection must not hide the statement that failed: its error is the one reported.
    await cleanup(run, 'ROLLBACK');
    throw error;
  }
}

async function migrateLocked(
  run: Run,
  migrations: Migration[],
  log: (message: string) => void,
): Promise<string[]> {
  const { client } = run;
  await client.query(CREATE_TRACKING_TABLE);
  const applied = await appliedChecksums(client);
  checkApplied(migrations, applied);
  checkOrder(migrations, applied);
  const pending = migrations.filter((migration) => !applied.has(migration.name));
  for (const migration of pending) {
    await apply(run, migration);
    log(`Applied ${migration.name}`);
  }
  return pending.map((migration) => migration.name);
}

// Returns the names of the migrations applied by this run; throws at the first failure. Progress goes
// to `log`, connection problems to `logError` (stderr for the script).
export async function runMigrations(
  pool: Pool,
  migrations: Migration[],
  log: (message: string) => void,
  logError: (message: string) => void = log,
): Promise<string[]> {
  checkNumbers(migrations);
  let isBroken = false;
  const markBroken = (): void => {
    isBroken = true;
  };
  const run: Run = { client: await pool.connect(), logError, markBroken };
  // A connection lost during the run emits 'error' on the client: without a listener the process
  // dies on an uncaught exception. The running query rejects too, so only class and code are logged.
  const onClientError = (error: Error): void => {
    markBroken();
    logError(`Database connection lost (${describeError(error)})`);
  };
  run.client.on('error', onClientError);
  try {
    try {
      // Waits for another runner, up to the lock_timeout of the connection (migrate.ts sets one).
      await run.client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    } catch (error: unknown) {
      // The lock may have been granted although the answer was lost: closing the connection frees it.
      markBroken();
      throw error;
    }
    try {
      return await migrateLocked(run, migrations, log);
    } finally {
      // A failing unlock (lost connection) must not hide the real error.
      await cleanup(run, 'SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    run.client.off('error', onClientError);
    run.client.release(isBroken);
  }
}
