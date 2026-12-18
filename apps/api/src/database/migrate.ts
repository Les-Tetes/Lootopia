/*
`npm run db:migrate`: applies the pending SQL migrations of apps/api/migrations to DATABASE_URL
(read from the environment, or from apps/api/.env). The folder is found from the script, not from
the current directory. Exits with 1 on the first failure, the failed migration rolled back.
*/
import { Pool } from 'pg';

import {
  describeFailure,
  migrationsDirectoryOf,
  readMigrations,
  runMigrations,
} from './migration-runner';

function write(message: string): void {
  process.stdout.write(`${message}\n`);
}

function writeError(message: string): void {
  process.stderr.write(`${message}\n`);
}

async function main(): Promise<void> {
  const scriptPath = process.argv[1];
  if (scriptPath === undefined) {
    throw new Error('Run this script with node (dist/database/migrate.js).');
  }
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
    const migrations = await readMigrations(migrationsDirectoryOf(scriptPath));
    const applied = await runMigrations(pool, migrations, write, writeError);
    write(applied.length === 0 ? 'Database up to date' : `${String(applied.length)} applied`);
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`Migration failed: ${describeFailure(error)}\n`);
  process.exitCode = 1;
});
