/*
`npm run db:migrate`: applies the pending SQL migrations of apps/api/migrations to DATABASE_URL
(read from the environment, or from apps/api/.env). Run from apps/api (npm does it). Exits with 1
on the first failure, the failed migration rolled back.
*/
import path from 'node:path';

import { Pool } from 'pg';

import { readMigrations, runMigrations } from './migration-runner';

function write(message: string): void {
  process.stdout.write(`${message}\n`);
}

// A server error names the statement that failed (never a row value: those are in its `detail`,
// which is not printed), and an error of the runner itself (no code) says what to fix. A connection
// error prints its class and code only: its message can name the host or the user.
function describe(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'unknown error';
  }
  const { code, severity } = error as { code?: unknown; severity?: unknown };
  if (typeof code !== 'string') {
    return `${error.name}: ${error.message}`;
  }
  const label = `${error.name} ${code}`;
  return typeof severity === 'string' ? `${label}: ${error.message}` : label;
}

function writeError(message: string): void {
  process.stderr.write(`${message}\n`);
}

async function main(): Promise<void> {
  const connectionString = process.env['DATABASE_URL'];
  if (connectionString === undefined || connectionString === '') {
    throw new Error('DATABASE_URL is required.');
  }
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
    // A runner waiting for the lock of another one (or of a half-open connection) gives up after 60 s.
    lock_timeout: 60_000,
  });
  // An idle connection dropped by the server emits 'error' on the pool: without a listener, the process dies.
  pool.on('error', (error) => {
    process.stderr.write(`Idle database connection lost (${error.name})\n`);
  });
  try {
    const migrations = await readMigrations(path.resolve('migrations'));
    const applied = await runMigrations(pool, migrations, write, writeError);
    write(applied.length === 0 ? 'Database up to date' : `${String(applied.length)} applied`);
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`Migration failed: ${describe(error)}\n`);
  process.exitCode = 1;
});
