import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

const VALID_URL = 'postgresql://user:password@localhost:5432/lootopia';

describe('validateEnvironment', () => {
  it('returns the port and the database URL when both are valid', () => {
    const environment = validateEnvironment({ PORT: '4000', DATABASE_URL: VALID_URL });

    expect(environment).toEqual({
      port: 4000,
      databaseUrl: VALID_URL,
      isApiDocumentationServed: false,
      filesDirectory: path.resolve('uploads'),
    });
  });

  it.each([
    ['the postgres:// protocol', 'postgres://user:password@db:5432/lootopia'],
    [
      'a URL without host (Unix socket given by a host parameter)',
      'postgresql:///lootopia?host=/var/run/postgresql',
    ],
    ['a percent-encoded password', 'postgresql://user:p%40ss@localhost:5432/db'],
  ])('accepts %s', (_case, url) => {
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
    expect(() => validateEnvironment({ DATABASE_URL: ' '.repeat(3) })).toThrow(
      'DATABASE_URL is missing',
    );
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
    expect(() =>
      validateEnvironment({ DATABASE_URL: 'mysql://user:s3cret@localhost/db' }),
    ).not.toThrow(/s3cret/);
  });

  it('throws when the password has an invalid percent-encoding', () => {
    expect(() =>
      validateEnvironment({ DATABASE_URL: 'postgresql://user:p%ZZ@localhost:5432/db' }),
    ).toThrow('DATABASE_URL must be a PostgreSQL URL');
  });
});

describe('validateEnvironment: FILES_DIRECTORY', () => {
  it.each([undefined, '', ' '.repeat(3)])(
    'stores the files in ./uploads when FILES_DIRECTORY is %j',
    (filesDirectory) => {
      expect(
        validateEnvironment({ FILES_DIRECTORY: filesDirectory, DATABASE_URL: VALID_URL })
          .filesDirectory,
      ).toBe(path.resolve('uploads'));
    },
  );

  it('resolves a relative FILES_DIRECTORY to an absolute path and keeps an absolute one', () => {
    const absolute = path.resolve('data', 'files');

    expect(
      validateEnvironment({ FILES_DIRECTORY: ' data/files ', DATABASE_URL: VALID_URL })
        .filesDirectory,
    ).toBe(absolute);
    expect(
      validateEnvironment({ FILES_DIRECTORY: absolute, DATABASE_URL: VALID_URL }).filesDirectory,
    ).toBe(absolute);
  });
});

describe('validateEnvironment: API documentation', () => {
  it.each(['development', 'test', ' Development ', 'TEST'])(
    'serves the API docs when NODE_ENV is %j',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({ NODE_ENV: nodeEnvironment, DATABASE_URL: VALID_URL })
          .isApiDocumentationServed,
      ).toBe(true);
    },
  );

  it.each([undefined, '', 'production', 'staging', 'dev'])(
    'hides the API docs when NODE_ENV is %j (fail closed)',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({ NODE_ENV: nodeEnvironment, DATABASE_URL: VALID_URL })
          .isApiDocumentationServed,
      ).toBe(false);
    },
  );
});
