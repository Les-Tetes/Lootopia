import { describe, expect, it } from '@jest/globals';

import { validateEnvironment } from './environment';

const DATABASE_URL = 'postgresql://user:password@localhost:5432/lootopia';
// The other required variables, so that each test isolates the mail settings.
const REQUIRED_VARIABLES = {
  PWA_ORIGIN: 'https://lootopia.example',
  MAP_TILE_ORIGIN: 'https://tile.openstreetmap.org',
  // Test value only, never used to sign a real token.
  JWT_SECRET: 'test-secret-of-at-least-32-chars!',
};

function mailSettings(
  variables: NodeJS.ProcessEnv,
): ReturnType<typeof validateEnvironment>['mail'] {
  return validateEnvironment({ ...REQUIRED_VARIABLES, DATABASE_URL, ...variables }).mail;
}

describe('validateEnvironment (mail settings)', () => {
  it('defaults to the local Mailpit without authentication', () => {
    expect(mailSettings({})).toEqual({
      host: 'localhost',
      port: 1025,
      secure: false,
      from: 'Lootopia <no-reply@lootopia.local>',
    });
  });

  it('returns the SMTP variables when they are set', () => {
    const settings = mailSettings({
      SMTP_HOST: 'smtp.example.org',
      SMTP_PORT: '465',
      SMTP_SECURE: 'TRUE',
      SMTP_USER: 'api',
      SMTP_PASSWORD: 's3cret',
      MAIL_FROM: 'Lootopia <bonjour@example.org>',
    });

    expect(settings).toEqual({
      host: 'smtp.example.org',
      port: 465,
      secure: true,
      auth: { user: 'api', password: 's3cret' },
      from: 'Lootopia <bonjour@example.org>',
    });
  });

  it.each(['1', '65535'])('accepts the SMTP port %s', (port) => {
    expect(mailSettings({ SMTP_PORT: port }).port).toBe(Number(port));
  });

  it.each(['0', '65536', '25.5', 'smtp'])('refuses the SMTP port %j', (port) => {
    expect(() => mailSettings({ SMTP_PORT: port })).toThrow(
      'SMTP_PORT must be an integer between 1 and 65535',
    );
  });
});

describe('validateEnvironment (SMTP security and sender)', () => {
  it('accepts SMTP_SECURE=false', () => {
    expect(mailSettings({ SMTP_SECURE: 'false' }).secure).toBe(false);
  });

  it('refuses an SMTP_SECURE value other than true or false', () => {
    expect(() => mailSettings({ SMTP_SECURE: 'yes' })).toThrow('SMTP_SECURE must be true or false');
  });

  it('refuses SMTP_USER without SMTP_PASSWORD', () => {
    expect(() => mailSettings({ SMTP_USER: 'api' })).toThrow(
      'SMTP_USER and SMTP_PASSWORD must be set together',
    );
  });

  it('refuses SMTP_PASSWORD without SMTP_USER', () => {
    expect(() => mailSettings({ SMTP_PASSWORD: 's3cret' })).toThrow(
      'SMTP_USER and SMTP_PASSWORD must be set together',
    );
  });

  it('never puts the SMTP password in the error message', () => {
    expect(() => mailSettings({ SMTP_PASSWORD: 's3cret' })).not.toThrow(/s3cret/u);
  });

  it('accepts a bare address as sender', () => {
    expect(mailSettings({ MAIL_FROM: 'bonjour@example.org' }).from).toBe('bonjour@example.org');
  });

  it.each(['Lootopia', 'Lootopia <bonjour>'])(
    'refuses the sender %j, which has no address',
    (from) => {
      expect(() => mailSettings({ MAIL_FROM: from })).toThrow(
        'MAIL_FROM must contain an e-mail address',
      );
    },
  );
});
