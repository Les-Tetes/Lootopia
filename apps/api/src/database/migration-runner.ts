/*
Applies the numbered SQL migrations of apps/api/migrations (cahier § 8.9): in name order, each one in
its own transaction, recorded with its checksum in the table migration_schema. An applied file is never
run again; an applied file changed afterwards stops the run (fix it with a new migration instead).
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

// 0001_baseline.sql, 0002_add_index.sql...: four digits, then lowercase words.
const MIGRATION_FILE = /^\d{4}_[\da-z_]+\.sql$/u;

// One runner at a time per database (two deployments started together): any constant key works.
const MIGRATION_LOCK_KEY = 8_216_082;

// A database migrated by Prisma Migrate before the switch (P001-082) holds exactly these migrations,
// whose result is 0001_baseline.sql. Prisma recorded the SHA-256 of each file as read: LF in a Linux
// checkout, CRLF in a Windows one. Another checksum means another version of the file (a draft).
const BASELINE = '0001_baseline';
const PRISMA_MIGRATIONS = [
  {
    name: '20261215143945_init',
    checksums: [
      'ac6dc38fdd4d3c9539edaab201d9de586147068019ca519cd7e11b187bd9f1f5',
      '3892f4d82841954b13cfa22c8ecae9a10fc8952f1a1400068b9f268f67ff87be',
    ],
  },
  {
    name: '20261216105351_data_model',
    checksums: [
      '58676f5a1eb30e73bf2c423348f30b52ce8127bd63f597e3c51176a8e1a77679',
      'ae89cb13245ca12c7b635692a6c2306c615153dd843078d56f625696bcf670e2',
    ],
  },
];

interface PrismaMigration {
  name: string;
  checksum: string;
  finished: boolean;
}

function isPrismaBaseline(rows: PrismaMigration[]): boolean {
  return (
    rows.length === PRISMA_MIGRATIONS.length &&
    PRISMA_MIGRATIONS.every(({ name, checksums }) =>
      rows.some((row) => row.name === name && row.finished && checksums.includes(row.checksum)),
    )
  );
}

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

/*
A database migrated by Prisma (table _prisma_migrations, nothing recorded yet) gets the baseline
recorded without running it: its tables and data stay as they are. Any other Prisma history (a
migration missing, failed, unknown or with another checksum) stops the run.
*/
async function adoptPrismaHistory(client: PoolClient, migrations: Migration[]): Promise<void> {
  const { rows } = await client.query<PrismaMigration>(
    `SELECT migration_name AS name, checksum, finished_at IS NOT NULL AS finished
     FROM _prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name`,
  );
  const baseline = migrations.find((migration) => migration.name === BASELINE);
  if (baseline === undefined || !isPrismaBaseline(rows)) {
    throw new Error(
      `The Prisma migrations of this database do not match ${BASELINE}: expected ${PRISMA_MIGRATIONS.map(({ name }) => name).join(', ')}, finished, with their final content.`,
    );
  }
  await record(client, baseline);
}

async function hasPrismaHistory(client: PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ present: boolean }>(
    "SELECT to_regclass('_prisma_migrations') IS NOT NULL AS present",
  );
  return rows[0]?.present === true;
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

async function apply(client: PoolClient, migration: Migration): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query(migration.sql);
    await record(client, migration);
    await client.query('COMMIT');
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function migrateLocked(
  client: PoolClient,
  migrations: Migration[],
  log: (message: string) => void,
): Promise<string[]> {
  await client.query(CREATE_TRACKING_TABLE);
  let applied = await appliedChecksums(client);
  if (applied.size === 0 && (await hasPrismaHistory(client))) {
    await adoptPrismaHistory(client, migrations);
    log(`Prisma history found: ${BASELINE} recorded as applied`);
    applied = await appliedChecksums(client);
  }
  checkApplied(migrations, applied);
  const pending = migrations.filter((migration) => !applied.has(migration.name));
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
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      return await migrateLocked(client, migrations, log);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}
