// Unit tests of the safeguards of the migration runner (P001-082): which files it refuses to run,
// where it looks for them, and what a failure prints.
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import {
  describeFailure,
  hasTransactionControl,
  migrationsDirectoryOf,
  readMigrations,
} from './migration-runner';

// An error of the PostgreSQL server, as pg gives it: a SQLSTATE code and a severity.
class ServerError extends Error {
  public override readonly name = 'ServerError';

  public constructor(
    public readonly code: string,
    public readonly severity: string,
    message: string,
  ) {
    super(message);
  }
}

function serverError(code: string, severity: string, message: string): Error {
  return new ServerError(code, severity, message);
}

describe('readMigrations: transaction control', () => {
  it('readMigrations_fileWithItsOwnCommit_throwsBeforeAnyConnection', async () => {
    const directory = path.resolve('apps/api/src/database/testing/migrations-fixture-transaction');

    await expect(readMigrations(directory)).rejects.toThrow(
      'Migration 0001_own_commit controls its own transaction',
    );
  });

  it('readMigrations_shippedMigrations_acceptsThemWithTheirPlpgsqlBodies', async () => {
    const directory = path.resolve('apps/api/migrations');

    const migrations = await readMigrations(directory);

    expect(migrations.map(({ name }) => name)).toContain('0001_init');
  });
});

describe('hasTransactionControl', () => {
  it.each([
    ['BEGIN;\nCREATE TABLE t (id integer);'],
    ['CREATE TABLE t (id integer);\ncommit;'],
    ['CREATE TABLE t (id integer); ROLLBACK;'],
    ['CREATE TABLE t (id integer);\nEND;'],
    ['START TRANSACTION;'],
    ['CREATE INDEX CONCURRENTLY t_idx ON t (id);'],
  ])('hasTransactionControl_%j_true', (sql) => {
    expect(hasTransactionControl(sql)).toBe(true);
  });

  it.each([
    ['CREATE TABLE t (id integer);'],
    ['CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RETURN NEW;\nEND;\n$$;'],
    ['CREATE FUNCTION g() RETURNS int LANGUAGE plpgsql AS $body$ BEGIN RETURN 1; END; $body$;'],
    ["-- COMMIT is only mentioned here, don't worry\nSELECT 1;"],
    ['/* ROLLBACK; */ SELECT 1;'],
    ["COMMENT ON TABLE t IS 'run; COMMIT; never';"],
    ['SELECT CASE WHEN true THEN 1 END;'],
  ])('hasTransactionControl_%j_false', (sql) => {
    expect(hasTransactionControl(sql)).toBe(false);
  });
});

describe('migrationsDirectoryOf', () => {
  it('migrationsDirectoryOf_compiledScript_isTheMigrationsFolderNextToDist', () => {
    const script = path.join('/srv', 'release', 'apps', 'api', 'dist', 'database', 'migrate.js');

    expect(migrationsDirectoryOf(script)).toBe(
      path.resolve('/srv', 'release', 'apps', 'api', 'migrations'),
    );
  });
});

describe('describeFailure', () => {
  it('describeFailure_syntaxErrorOfAMigration_printsCodeAndMessage', () => {
    expect(describeFailure(serverError('42P01', 'ERROR', 'relation "chase" does not exist'))).toBe(
      'ServerError 42P01: relation "chase" does not exist',
    );
  });

  it.each([
    ['28P01', 'FATAL', 'password authentication failed for user "lootopia_prod"'],
    ['3D000', 'FATAL', 'database "lootopia_prod" does not exist'],
    ['22P02', 'ERROR', 'invalid input syntax for type uuid: "jane@example.com"'],
    ['23505', 'ERROR', 'duplicate key value violates unique constraint'],
  ])('describeFailure_%s_printsTheCodeOnly', (code, severity, message) => {
    const printed = describeFailure(serverError(code, severity, message));

    expect(printed).toBe(`ServerError ${code}`);
  });

  it('describeFailure_connectionErrorWithCode_printsClassAndCodeOnly', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED 10.0.0.5:5432'), {
      code: 'ECONNREFUSED',
    });

    expect(describeFailure(error)).toBe('Error ECONNREFUSED');
  });

  it('describeFailure_runnerError_printsItsMessage', () => {
    expect(describeFailure(new Error('DATABASE_URL is required.'))).toBe(
      'Error: DATABASE_URL is required.',
    );
    expect(describeFailure('not an error')).toBe('unknown error');
  });
});
