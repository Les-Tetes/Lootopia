import { describe, expect, it } from '@jest/globals';

import { redactSensitiveText } from './redact';

describe('redactSensitiveText: secrets and tokens', () => {
  it.each([
    ['password=hunter2 next', 'password=[REDACTED] next'],
    ['{"password":"correct horse battery"}', '{"password":[REDACTED]}'],
    ["{ newPassword: 'correct horse' }", '{ newPassword: [REDACTED] }'],
    ['accessToken = abc.def.ghi', 'accessToken = [REDACTED]'],
    ['JWT_SECRET=s3cret', 'JWT_SECRET=[REDACTED]'],
    ['Cookie: session=abc', 'Cookie: [REDACTED]'],
    ['Authorization: Bearer abc.def.ghi', 'Authorization: [REDACTED]'],
    ['authorization=Basic dXNlcjpwYXNz', 'authorization=[REDACTED]'],
    ["passwordHash: '$argon2id$v=19$m=65536'", 'passwordHash: [REDACTED]'],
    ['password_hash=abc', 'password_hash=[REDACTED]'],
    ["{ refreshTokenHash: 'abc' }", '{ refreshTokenHash: [REDACTED] }'],
    ['tokenHash=abc', 'tokenHash=[REDACTED]'],
    ["cookies: { refresh: 'rt_abc' }", 'cookies: [REDACTED]'],
  ])('masks the value of a secret key in %j', (text, expected) => {
    expect(redactSensitiveText(text)).toBe(expected);
  });

  it('masks a bearer token written without its key', () => {
    expect(redactSensitiveText('sent Bearer eyJhbGciOiJIUzI1NiJ9.e30 twice')).toBe(
      'sent Bearer [REDACTED] twice',
    );
  });

  it('masks the credentials of any Authorization scheme up to the end of the line', () => {
    expect(
      redactSensitiveText('Authorization: Digest username="jane", response="abc"\nnext line'),
    ).toBe('Authorization: [REDACTED]\nnext line');
  });

  it('masks every cookie of a Cookie header', () => {
    expect(redactSensitiveText('headers Cookie: sid=abc; refresh=def\nnext line')).toBe(
      'headers Cookie: [REDACTED]\nnext line',
    );
  });

  it('masks a quoted value that holds an escaped quote', () => {
    expect(redactSensitiveText('{"password":"pa\\"ss word","name":"x"}')).toBe(
      '{"password":[REDACTED],"name":"x"}',
    );
  });
});

describe('redactSensitiveText: URLs and e-mail addresses', () => {
  it('masks the password of a URL', () => {
    expect(
      redactSensitiveText('connect postgresql://lootopia:s3cret@localhost:5432/db failed'),
    ).toBe('connect postgresql://lootopia:[REDACTED]@localhost:5432/db failed');
  });

  it('masks every e-mail address, accented ones included', () => {
    expect(redactSensitiveText('User jane.doe+hunt@example.co.uk invited jérôme@exemple.fr.')).toBe(
      'User [EMAIL] invited [EMAIL].',
    );
  });

  it('masks an e-mail address whose local part holds an underscore', () => {
    expect(redactSensitiveText('invitation sent to john_smith@gmail.com')).toBe(
      'invitation sent to [EMAIL]',
    );
  });

  it('masks an e-mail address whose domain starts with a digit', () => {
    expect(redactSensitiveText('contact jane@163.com or x@1und1.de')).toBe(
      'contact [EMAIL] or [EMAIL]',
    );
  });

  it('masks the password of a URL with an empty user', () => {
    expect(redactSensitiveText('connect redis://:s3cret@cache:6379 failed')).toBe(
      'connect redis://:[REDACTED]@cache:6379 failed',
    );
  });

  it('masks the long password of a URL', () => {
    const password = 'p'.repeat(1000);

    expect(redactSensitiveText(`postgresql://lootopia:${password}@localhost/db`)).toBe(
      'postgresql://lootopia:[REDACTED]@localhost/db',
    );
  });
});

describe('redactSensitiveText: GPS coordinates and plain text', () => {
  it.each([
    [
      'position lat=48.8566 lng=2.3522 for hunt X',
      'position lat=[REDACTED] lng=[REDACTED] for hunt X',
    ],
    ['{"latitude": -12.5, "longitude": 2}', '{"latitude": [REDACTED], "longitude": [REDACTED]}'],
    ['lon=2.35', 'lon=[REDACTED]'],
    ['coordinates: [2.35, 48.85] end', 'coordinates: [REDACTED] end'],
  ])('masks the GPS coordinates in %j', (text, expected) => {
    expect(redactSensitiveText(text)).toBe(expected);
  });

  it('leaves words that only contain a coordinate key unchanged', () => {
    const text = 'template: x, translate=1';

    expect(redactSensitiveText(text)).toBe(text);
  });

  it('leaves a text without secret unchanged', () => {
    const text =
      'basic validation failed\n    at run (node_modules/.pnpm/@nestjs+core@12.6.0/index.js:12:3)';

    expect(redactSensitiveText(text)).toBe(text);
  });
});

describe('redactSensitiveText: time', () => {
  // Measured before the cap on the URL password: 1.9 s for this 100 kB line, 73 ms after.
  it.each([
    '//a:',
    'a@b.',
    'password=',
    'password="',
    'cookie=',
    'bearer ',
    'a.',
    'passwordHash=',
    'tokentoken',
    'a_b@1.',
    'lat=1',
    'coordinates: [',
    'authorization: ',
  ])('handles a 100 kB line made of %j in well under a second', (piece) => {
    const line = piece.repeat(Math.ceil(100_000 / piece.length));
    const start = performance.now();

    redactSensitiveText(line);

    expect(performance.now() - start).toBeLessThan(1000);
  });
});
