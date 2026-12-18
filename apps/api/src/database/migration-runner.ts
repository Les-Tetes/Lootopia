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
const MIGRATION_LOCK_KEY = 8_216_082;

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
  return await Promise.all(
    files.map(async (file) => {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- file name listed above and matching MIGRATION_FILE
      const sql = await readFile(path.join(directory, file), 'utf8');
      return { name: file.slice(0, -'.sql'.length), sql, checksum: checksumOf(sql) };
    }),
  );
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

// A new file numbered below an applied one (two branches adding the same number) would run in a
// different order than on a fresh database: it stops the run.
function checkOrder(pending: Migration[], applied: Map<string, string>): void {
  let last: string | undefined;
  for (const name of applied.keys()) {
    if (last === undefined || compareNames(name, last) > 0) {
      last = name;
    }
  }
  const late = pending.find(
    (migration) => last !== undefined && compareNames(migration.name, last) < 0,
  );
  if (late !== undefined) {
    throw new Error(
      `Migration ${late.name} is numbered before ${String(last)}, already applied: give it the next number.`,
    );
  }
}

// Runs a cleanup step whose failure (a lost connection) must not hide the error being reported.
async function didSucceed(step: () => Promise<unknown>): Promise<boolean> {
  try {
    await step();
    return true;
  } catch {
    // Ignored on purpose: the caller already has an error to report.
    return false;
  }
}

async function apply(client: PoolClient, migration: Migration): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query(migration.sql);
    await record(client, migration);
    await client.query('COMMIT');
  } catch (error: unknown) {
    // A broken connection must not hide the statement that failed: its error is the one reported.
    await didSucceed(async () => await client.query('ROLLBACK'));
    throw error;
  }
}

async function migrateLocked(
  client: PoolClient,
  migrations: Migration[],
  log: (message: string) => void,
): Promise<string[]> {
  await client.query(CREATE_TRACKING_TABLE);
  const applied = await appliedChecksums(client);
  checkApplied(migrations, applied);
  const pending = migrations.filter((migration) => !applied.has(migration.name));
  checkOrder(pending, applied);
  for (const migration of pending) {
    await apply(client, migration);
    log(`Applied ${migration.name}`);
  }
  return pending.map((migration) => migration.name);
}

// Returns the names of the migrations applied by this run; throws at the first failure.
export async function runMigrations(
  pool: Pool,
  migrations: Migration[],
  log: (message: string) => void,
): Promise<string[]> {
  const client = await pool.connect();
  // A connection that could not release the lock is destroyed: closing it frees the lock.
  let isUnlocked = true;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      return await migrateLocked(client, migrations, log);
    } finally {
      // A failing unlock (lost connection) must not hide the real error.
      isUnlocked = await didSucceed(
        async () => await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]),
      );
    }
  } finally {
    client.release(!isUnlocked);
  }
}
