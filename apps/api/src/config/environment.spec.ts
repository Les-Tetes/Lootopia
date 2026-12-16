import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

const VALID_URL = 'postgresql://user:password@localhost:5432/lootopia';
// The other required variables, so that each test isolates the one it checks.
const ORIGINS = {
  PWA_ORIGIN: 'https://lootopia.example',
  MAP_TILE_ORIGIN: 'https://tile.openstreetmap.org',
};
const VALID_VARIABLES = { ...ORIGINS, DATABASE_URL: VALID_URL };

describe('validateEnvironment', () => {
  it('returns the port and the database URL when both are valid', () => {
    const environment = validateEnvironment({ ...ORIGINS, PORT: '4000', DATABASE_URL: VALID_URL });

    expect(environment).toEqual({
      port: 4000,
      databaseUrl: VALID_URL,
      isApiDocumentationServed: false,
      filesDirectory: path.resolve('uploads'),
      pwaOrigin: 'https://lootopia.example',
      mapTileOrigin: 'https://tile.openstreetmap.org',
      rateLimit: { limit: 100, windowMs: 60_000 },
      trustedProxyHops: 0,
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
    expect(validateEnvironment({ ...ORIGINS, DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it('defaults the port to 3000 when PORT is missing or invalid', () => {
    expect(validateEnvironment({ ...ORIGINS, DATABASE_URL: VALID_URL }).port).toBe(3000);
    expect(validateEnvironment({ ...ORIGINS, PORT: 'abc', DATABASE_URL: VALID_URL }).port).toBe(
      3000,
    );
  });
});

describe('validateEnvironment: database URL', () => {
  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnvironment(ORIGINS)).toThrow('DATABASE_URL is missing');
  });

  it('throws when DATABASE_URL is blank', () => {
    expect(() => validateEnvironment({ ...ORIGINS, DATABASE_URL: ' '.repeat(3) })).toThrow(
      'DATABASE_URL is missing',
    );
  });

  it('throws when DATABASE_URL is not a URL', () => {
    expect(() => validateEnvironment({ ...ORIGINS, DATABASE_URL: 'not a url' })).toThrow(
      'DATABASE_URL must be a PostgreSQL URL',
    );
  });

  it('throws when DATABASE_URL is not a PostgreSQL URL', () => {
    expect(() =>
      validateEnvironment({ ...ORIGINS, DATABASE_URL: 'mysql://user@localhost/lootopia' }),
    ).toThrow('DATABASE_URL must be a PostgreSQL URL');
  });

  it('returns the URL without surrounding whitespace', () => {
    expect(validateEnvironment({ ...ORIGINS, DATABASE_URL: ` ${VALID_URL}\r` }).databaseUrl).toBe(
      VALID_URL,
    );
  });

  it('never puts the URL, which holds the password, in the error message', () => {
    expect(() =>
      validateEnvironment({ ...ORIGINS, DATABASE_URL: 'mysql://user:s3cret@localhost/db' }),
    ).not.toThrow(/s3cret/);
  });

  it('throws when the password has an invalid percent-encoding', () => {
    expect(() =>
      validateEnvironment({ ...ORIGINS, DATABASE_URL: 'postgresql://user:p%ZZ@localhost:5432/db' }),
    ).toThrow('DATABASE_URL must be a PostgreSQL URL');
  });
});

describe('validateEnvironment: FILES_DIRECTORY', () => {
  it.each([undefined, '', ' '.repeat(3)])(
    'stores the files in ./uploads when FILES_DIRECTORY is %j',
    (filesDirectory) => {
      expect(
        validateEnvironment({
          ...ORIGINS,
          FILES_DIRECTORY: filesDirectory,
          DATABASE_URL: VALID_URL,
        }).filesDirectory,
      ).toBe(path.resolve('uploads'));
    },
  );

  it('resolves a relative FILES_DIRECTORY to an absolute path and keeps an absolute one', () => {
    const absolute = path.resolve('data', 'files');

    expect(
      validateEnvironment({ ...ORIGINS, FILES_DIRECTORY: ' data/files ', DATABASE_URL: VALID_URL })
        .filesDirectory,
    ).toBe(absolute);
    expect(
      validateEnvironment({ ...ORIGINS, FILES_DIRECTORY: absolute, DATABASE_URL: VALID_URL })
        .filesDirectory,
    ).toBe(absolute);
  });
});

describe('validateEnvironment: API documentation', () => {
  it.each(['development', 'test', ' Development ', 'TEST'])(
    'serves the API docs when NODE_ENV is %j',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({ ...ORIGINS, NODE_ENV: nodeEnvironment, DATABASE_URL: VALID_URL })
          .isApiDocumentationServed,
      ).toBe(true);
    },
  );

  it.each([undefined, '', 'production', 'staging', 'dev'])(
    'hides the API docs when NODE_ENV is %j (fail closed)',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({ ...ORIGINS, NODE_ENV: nodeEnvironment, DATABASE_URL: VALID_URL })
          .isApiDocumentationServed,
      ).toBe(false);
    },
  );
});

describe('validateEnvironment: CORS and CSP origins', () => {
  it('keeps only the origin of PWA_ORIGIN and MAP_TILE_ORIGIN', () => {
    const environment = validateEnvironment({
      ...VALID_VARIABLES,
      PWA_ORIGIN: ' https://lootopia.example:8443/ ',
      MAP_TILE_ORIGIN: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    });

    expect(environment.pwaOrigin).toBe('https://lootopia.example:8443');
    expect(environment.mapTileOrigin).toBe('https://tile.openstreetmap.org');
  });

  it.each(['PWA_ORIGIN', 'MAP_TILE_ORIGIN'])('throws when %s is missing', (name) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, [name]: undefined })).toThrow(
      `${name} is missing`,
    );
  });

  it.each(['PWA_ORIGIN', 'MAP_TILE_ORIGIN'])('throws when %s is blank', (name) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, [name]: '  ' })).toThrow(
      `${name} is missing`,
    );
  });

  it.each([
    ['PWA_ORIGIN', 'not a url'],
    ['PWA_ORIGIN', 'ftp://lootopia.example'],
    ['MAP_TILE_ORIGIN', 'tile.openstreetmap.org'],
    ['MAP_TILE_ORIGIN', 'javascript:alert(1)'],
  ])('throws when %s is %j, not an http or https URL', (name, value) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, [name]: value })).toThrow(
      `${name} must be an http or https URL`,
    );
  });
});

describe('validateEnvironment: rate limit', () => {
  it('reads RATE_LIMIT and RATE_LIMIT_WINDOW_SECONDS, down to 1', () => {
    const environment = validateEnvironment({
      ...VALID_VARIABLES,
      RATE_LIMIT: '1',
      RATE_LIMIT_WINDOW_SECONDS: '1',
    });

    expect(environment.rateLimit).toEqual({ limit: 1, windowMs: 1000 });
  });

  it('uses 100 requests per 60 seconds when both are unset or blank', () => {
    const environment = validateEnvironment({ ...VALID_VARIABLES, RATE_LIMIT: ' ' });

    expect(environment.rateLimit).toEqual({ limit: 100, windowMs: 60_000 });
  });

  it.each([
    ['RATE_LIMIT', '0'],
    ['RATE_LIMIT', '-1'],
    ['RATE_LIMIT', '1.5'],
    ['RATE_LIMIT', 'abc'],
    ['RATE_LIMIT_WINDOW_SECONDS', '0'],
    ['RATE_LIMIT_WINDOW_SECONDS', '1.5'],
  ])('throws when %s is %j, not a positive integer', (name, value) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, [name]: value })).toThrow(
      `${name} must be a positive integer`,
    );
  });
});

describe('validateEnvironment: trusted proxies', () => {
  it.each([
    ['1', 1],
    ['0', 0],
    [' ', 0],
  ])('reads TRUSTED_PROXY_HOPS=%j as %d', (value, expected) => {
    expect(
      validateEnvironment({ ...VALID_VARIABLES, TRUSTED_PROXY_HOPS: value }).trustedProxyHops,
    ).toBe(expected);
  });

  it.each(['-1', '1.5', 'yes'])('throws when TRUSTED_PROXY_HOPS is %j', (value) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, TRUSTED_PROXY_HOPS: value })).toThrow(
      'TRUSTED_PROXY_HOPS must be 0 or a positive integer',
    );
  });
});
