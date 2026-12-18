// Variables of the authentication (cahier § 8.3): refresh cookie and JWT secret.
import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

// Test value only, never used to sign a real token.
const JWT_SECRET = 'test-secret-of-at-least-32-chars!';
const VALID_VARIABLES = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/lootopia',
  PWA_ORIGIN: 'https://lootopia.example',
  MAP_TILE_ORIGIN: 'https://tile.openstreetmap.org',
  JWT_SECRET,
};

describe('validateEnvironment: refresh cookie', () => {
  it.each([undefined, '', 'production', ' Production ', 'staging', 'dev'])(
    'makes the refresh cookie Secure when NODE_ENV is %j (fail closed)',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({
          ...VALID_VARIABLES,
          NODE_ENV: nodeEnvironment,
        }).isRefreshCookieSecure,
      ).toBe(true);
    },
  );

  it.each(['development', 'test', ' Development '])(
    'does not make the refresh cookie Secure when NODE_ENV is %j',
    (nodeEnvironment) => {
      expect(
        validateEnvironment({
          ...VALID_VARIABLES,
          NODE_ENV: nodeEnvironment,
        }).isRefreshCookieSecure,
      ).toBe(false);
    },
  );
});

describe('validateEnvironment: JWT_SECRET', () => {
  it('returns the secret without surrounding whitespace', () => {
    expect(
      validateEnvironment({ ...VALID_VARIABLES, JWT_SECRET: ` ${JWT_SECRET}\r` }).jwtSecret,
    ).toBe(JWT_SECRET);
  });

  it.each([undefined, '', 'x'.repeat(31)])('throws when JWT_SECRET is %j', (secret) => {
    expect(() => validateEnvironment({ ...VALID_VARIABLES, JWT_SECRET: secret })).toThrow(
      'JWT_SECRET must hold at least 32 characters',
    );
  });

  it('never puts the secret in the error message', () => {
    expect(() =>
      validateEnvironment({ ...VALID_VARIABLES, JWT_SECRET: 'tooShortS3cret' }),
    ).not.toThrow(/tooShortS3cret/);
  });
});
