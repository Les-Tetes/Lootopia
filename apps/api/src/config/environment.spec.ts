import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

const VALID_URL = 'postgresql://user:password@localhost:5432/lootopia';

describe('validateEnvironment', () => {
  it('returns the port and the database URL when both are valid', () => {
    const environment = validateEnvironment({ PORT: '4000', DATABASE_URL: VALID_URL });

    expect(environment).toEqual({ port: 4000, databaseUrl: VALID_URL, isProduction: false });
  });

  it.each([
    ['the postgres:// protocol', 'postgres://user:password@db:5432/lootopia'],
    ['a URL without host (Unix socket given by a host parameter)', 'postgresql:///lootopia?host=/var/run/postgresql'],
    ['a percent-encoded password', 'postgresql://user:p%40ss@localhost:5432/db'],
  ])('accepts %s', (_case, url) => {
    expect(validateEnvironment({ DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it('defaults the port to 3000 when PORT is missing or invalid', () => {
    expect(validateEnvironment({ DATABASE_URL: VALID_URL }).port).toBe(3000);
    expect(validateEnvironment({ PORT: 'abc', DATABASE_URL: VALID_URL }).port).toBe(3000);
  });

  it('flags production when NODE_ENV is production', () => {
    expect(validateEnvironment({ NODE_ENV: 'production', DATABASE_URL: VALID_URL }).isProduction).toBe(true);
  });

  it('flags production whatever the case and the surrounding spaces of NODE_ENV', () => {
    expect(validateEnvironment({ NODE_ENV: ' Production ', DATABASE_URL: VALID_URL }).isProduction).toBe(true);
  });

  it('is not production when NODE_ENV is another value', () => {
    expect(validateEnvironment({ NODE_ENV: 'development', DATABASE_URL: VALID_URL }).isProduction).toBe(false);
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnvironment({})).toThrow('DATABASE_URL is missing');
  });

  it('throws when DATABASE_URL is blank', () => {
    expect(() => validateEnvironment({ DATABASE_URL: ' '.repeat(3) })).toThrow('DATABASE_URL is missing');
  });

  it('throws when DATABASE_URL is not a URL', () => {
    expect(() => validateEnvironment({ DATABASE_URL: 'not a url' })).toThrow(
      'DATABASE_URL must be a PostgreSQL URL',
    );
  });

  it('throws when DATABASE_URL is not a PostgreSQL URL', () => {
    expect(() => validateEnvironment({ DATABASE_URL: 'mysql://user@localhost/lootopia' })).toThrow(
      'DATABASE_URL must be a PostgreSQL URL',
    );
  });

  it('returns the URL without surrounding whitespace', () => {
    expect(validateEnvironment({ DATABASE_URL: ` ${VALID_URL}\r` }).databaseUrl).toBe(VALID_URL);
  });

  it('never puts the URL, which holds the password, in the error message', () => {
    expect(() => validateEnvironment({ DATABASE_URL: 'mysql://user:s3cret@localhost/db' })).not.toThrow(
      /s3cret/,
    );
  });

  it('throws when the password has an invalid percent-encoding', () => {
    expect(() => validateEnvironment({ DATABASE_URL: 'postgresql://user:p%ZZ@localhost:5432/db' })).toThrow(
      'DATABASE_URL must be a PostgreSQL URL',
    );
  });
});
