import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

const VALID_URL = 'postgresql://user:password@localhost:5432/lootopia';
// The other required variables, so that each test isolates the one it checks.
// Test value only, never used to sign a real token.
const JWT_SECRET = 'test-secret-of-at-least-32-chars!';
const REQUIRED_VARIABLES = {
  PWA_ORIGIN: 'https://lootopia.example',
  MAP_TILE_ORIGIN: 'https://tile.openstreetmap.org',
  JWT_SECRET,
};
const VALID_VARIABLES = { ...REQUIRED_VARIABLES, DATABASE_URL: VALID_URL };

describe('validateEnvironment', () => {
  it('returns the port and the database URL when both are valid', () => {
    const environment = validateEnvironment({
      ...REQUIRED_VARIABLES,
      PORT: '4000',
      DATABASE_URL: VALID_URL,
    });

    expect(environment).toEqual({
      port: 4000,
      databaseUrl: VALID_URL,
      databasePoolMax: 10,
      isApiDocumentationServed: false,
      filesDirectory: path.resolve('uploads'),
      pwaOrigin: 'https://lootopia.example',
      mapTileOrigin: 'https://tile.openstreetmap.org',
      rateLimit: { limit: 60, windowMs: 60_000 },
      trustedProxyHops: 0,
      jwtSecret: JWT_SECRET,
      isRefreshCookieSecure: true,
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
    expect(validateEnvironment({ ...REQUIRED_VARIABLES, DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it('defaults the port to 3000 when PORT is missing or invalid', () => {
    expect(validateEnvironment({ ...REQUIRED_VARIABLES, DATABASE_URL: VALID_URL }).port).toBe(3000);
    expect(
      validateEnvironment({ ...REQUIRED_VARIABLES, PORT: 'abc', DATABASE_URL: VALID_URL }).port,
    ).toBe(3000);
  });
});

describe('validateEnvironment: database URL', () => {
  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnvironment(REQUIRED_VARIABLES)).toThrow('DATABASE_URL is missing');
  });

  it('throws when DATABASE_URL is blank', () => {
    expect(() =>
      validateEnvironment({ ...REQUIRED_VARIABLES, DATABASE_URL: ' '.repeat(3) }),
    ).toThrow('DATABASE_URL is missing');
  });

  it('throws when DATABASE_URL is not a URL', () => {
    expect(() => validateEnvironment({ ...REQUIRED_VARIABLES, DATABASE_URL: 'not a url' })).toThrow(
      'DATABASE_URL must be a PostgreSQL URL',
    );
  });

  it('throws when DATABASE_URL is not a PostgreSQL URL', () => {
    expect(() =>
      validateEnvironment({
        ...REQUIRED_VARIABLES,
        DATABASE_URL: 'mysql://user@localhost/lootopia',
      }),
    ).toThrow('DATABASE_URL must be a PostgreSQL URL');
  });

  it('returns the URL without surrounding whitespace', () => {
    expect(
      validateEnvironment({ ...REQUIRED_VARIABLES, DATABASE_URL: ` ${VALID_URL}\r` }).databaseUrl,
    ).toBe(VALID_URL);
  });

  it('never puts the URL, which holds the password, in the error message', () => {
    expect(() =>
      validateEnvironment({
        ...REQUIRED_VARIABLES,
        DATABASE_URL: 'mysql://user:s3cret@localhost/db',
      }),
    ).not.toThrow(/s3cret/);
  });

  it('throws when the password has an invalid percent-encoding', () => {
    expect(() =>
      validateEnvironment({
        ...REQUIRED_VARIABLES,
        DATABASE_URL: 'postgresql://user:p%ZZ@localhost:5432/db',
      }),
    ).toThrow('DATABASE_URL must be a PostgreSQL URL');
  });
});

describe('validateEnvironment: FILES_DIRECTORY', () => {
  it.each([undefined, '', ' '.repeat(3)])(
    'stores the files in ./uploads when FILES_DIRECTORY is %j',
    (filesDirectory) => {
      expect(
        validateEnvironment({
          ...REQUIRED_VARIABLES,
          FILES_DIRECTORY: filesDirectory,
          DATABASE_URL: VALID_URL,
        }).filesDirectory,
      ).toBe(path.resolve('uploads'));
    },
  );

  it('resolves a relative FILES_DIRECTORY to an absolute path and keeps an absolute one', () => {
    const absolute = path.resolve('data', 'files');

    expect(
      validateEnvironment({
        ...REQUIRED_VARIABLES,
        FILES_DIRECTORY: ' data/files ',
        DATABASE_URL: VALID_URL,
      }).filesDirectory,
    ).toBe(absolute);
    expect(
      validateEnvironment({
        ...REQUIRED_VARIABLES,
        FILES_DIRECTORY: absolute,
        DATABASE_URL: VALID_URL,
      }).filesDirectory,
    ).toBe(absolute);
  });
});

describe('validateEnvironment: API documentation', () => {
  it.each(['development', 'test', ' Development ', 'TEST'])(
    'serves the API docs when NODE_ENV is %j',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({
          ...REQUIRED_VARIABLES,
          NODE_ENV: nodeEnvironment,
          DATABASE_URL: VALID_URL,
        }).isApiDocumentationServed,
      ).toBe(true);
    },
  );

  it.each([undefined, '', 'production', 'staging', 'dev'])(
    'hides the API docs when NODE_ENV is %j (fail closed)',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({
          ...REQUIRED_VARIABLES,
          NODE_ENV: nodeEnvironment,
          DATABASE_URL: VALID_URL,
        }).isApiDocumentationServed,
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

describe('validateEnvironment: origins in production', () => {
  it.each(['PWA_ORIGIN', 'MAP_TILE_ORIGIN'])('throws when %s is http in production', (name) => {
    expect(() =>
      validateEnvironment({
        ...VALID_VARIABLES,
        NODE_ENV: 'production',
        [name]: 'http://lootopia.example',
      }),
    ).toThrow(`${name} must be an https URL in production`);
  });

  it('accepts https origins in production', () => {
    const environment = validateEnvironment({ ...VALID_VARIABLES, NODE_ENV: ' Production ' });

    expect([environment.pwaOrigin, environment.mapTileOrigin]).toEqual([
      'https://lootopia.example',
      'https://tile.openstreetmap.org',
    ]);
  });

  it('accepts an http origin outside production (local development)', () => {
    const environment = validateEnvironment({
      ...VALID_VARIABLES,
      NODE_ENV: 'development',
      PWA_ORIGIN: 'http://localhost:5173',
    });

    expect(environment.pwaOrigin).toBe('http://localhost:5173');
  });

  it('throws when MAP_TILE_ORIGIN holds a subdomain template, which a CSP cannot hold', () => {
    expect(() =>
      validateEnvironment({
        ...VALID_VARIABLES,
        MAP_TILE_ORIGIN: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      }),
    ).toThrow('MAP_TILE_ORIGIN must not hold a URL template in its host');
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

  it('uses 60 requests per 60 seconds when both are unset or blank', () => {
    const environment = validateEnvironment({ ...VALID_VARIABLES, RATE_LIMIT: ' ' });

    expect(environment.rateLimit).toEqual({ limit: 60, windowMs: 60_000 });
  });

  it.each([
    ['RATE_LIMIT', '0'],
    ['RATE_LIMIT', '-1'],
    ['RATE_LIMIT', '1.5'],
    ['RATE_LIMIT', 'abc'],
    ['RATE_LIMIT_WINDOW_SECONDS', '0'],
    ['RATE_LIMIT_WINDOW_SECONDS', '1.5'],
    ['RATE_LIMIT', '0x10'],
    ['RATE_LIMIT', '1e2'],
    ['RATE_LIMIT', '0b11'],
    ['RATE_LIMIT_WINDOW_SECONDS', '60.0'],
  ])('throws when %s is %j, not a positive integer', (name, value) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, [name]: value })).toThrow(
      `${name} must be a positive integer`,
    );
  });
});

describe('validateEnvironment: database pool size', () => {
  it.each([
    ['25', 25],
    [' ', 10],
  ])('reads DATABASE_POOL_MAX=%j as %d', (value, expected) => {
    expect(
      validateEnvironment({ ...VALID_VARIABLES, DATABASE_POOL_MAX: value }).databasePoolMax,
    ).toBe(expected);
  });

  it.each(['0', '-1', '1.5', 'many', '1e1'])('throws when DATABASE_POOL_MAX is %j', (value) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, DATABASE_POOL_MAX: value })).toThrow(
      'DATABASE_POOL_MAX must be a positive integer',
    );
  });
});

describe('validateEnvironment: trusted proxies', () => {
  it.each([
    ['1', 1],
    ['0', 0],
    [' ', 0],
    ['5', 5],
  ])('reads TRUSTED_PROXY_HOPS=%j as %d', (value, expected) => {
    expect(
      validateEnvironment({ ...VALID_VARIABLES, TRUSTED_PROXY_HOPS: value }).trustedProxyHops,
    ).toBe(expected);
  });

  it.each(['-1', '1.5', 'yes', '1e1', '0x1', '0b1', '1.0', '6'])(
    'throws when TRUSTED_PROXY_HOPS is %j, which would trust addresses written by the client',
    (value) => {
      expect(() => validateEnvironment({ ...VALID_VARIABLES, TRUSTED_PROXY_HOPS: value })).toThrow(
        'TRUSTED_PROXY_HOPS must be an integer from 0 to 5',
      );
    },
  );
});
