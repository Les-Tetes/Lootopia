import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

const VALID_URL = 'postgresql://user:password@localhost:5432/lootopia?schema=public';

describe('validateEnvironment', () => {
  it('returns the port and the database URL when both are valid', () => {
    const environment = validateEnvironment({ PORT: '4000', DATABASE_URL: VALID_URL });

    expect(environment).toEqual({ port: 4000, databaseUrl: VALID_URL });
  });

  it('accepts the postgres:// protocol', () => {
    const url = 'postgres://user:password@db:5432/lootopia';

    expect(validateEnvironment({ DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it('defaults the port to 3000 when PORT is missing or invalid', () => {
    expect(validateEnvironment({ DATABASE_URL: VALID_URL }).port).toBe(3000);
    expect(validateEnvironment({ PORT: 'abc', DATABASE_URL: VALID_URL }).port).toBe(3000);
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

  it('accepts a URL without host, such as a Unix socket given by a host parameter', () => {
    const url = 'postgresql:///lootopia?host=/var/run/postgresql';

    expect(validateEnvironment({ DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it('returns the URL without surrounding whitespace', () => {
    expect(validateEnvironment({ DATABASE_URL: ` ${VALID_URL}\r` }).databaseUrl).toBe(VALID_URL);
  });

  it('never puts the URL, which holds the password, in the error message', () => {
    expect(() => validateEnvironment({ DATABASE_URL: 'mysql://user:s3cret@localhost/db' })).not.toThrow(
      /s3cret/,
    );
  });
});
