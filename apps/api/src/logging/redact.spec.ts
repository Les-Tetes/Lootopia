import { describe, expect, it } from '@jest/globals';

import { redactSensitiveText } from './redact';

describe('redactSensitiveText', () => {
  it.each([
    ['password=hunter2 next', 'password=[REDACTED] next'],
    ['{"password":"correct horse battery"}', '{"password":[REDACTED]}'],
    ["{ newPassword: 'correct horse' }", '{ newPassword: [REDACTED] }'],
    ['accessToken = abc.def.ghi', 'accessToken = [REDACTED]'],
    ['JWT_SECRET=s3cret', 'JWT_SECRET=[REDACTED]'],
    ['Cookie: session=abc', 'Cookie: [REDACTED]'],
    ['Authorization: Bearer abc.def.ghi', 'Authorization: [REDACTED]'],
    ['authorization=Basic dXNlcjpwYXNz', 'authorization=[REDACTED]'],
  ])('masks the value of a secret key in %j', (text, expected) => {
    expect(redactSensitiveText(text)).toBe(expected);
  });

  it('masks a bearer token written without its key', () => {
    expect(redactSensitiveText('sent Bearer eyJhbGciOiJIUzI1NiJ9.e30 twice')).toBe(
      'sent Bearer [REDACTED] twice',
    );
  });

  it('masks the password of a URL', () => {
    expect(
      redactSensitiveText('connect postgresql://lootopia:s3cret@localhost:5432/db failed'),
    ).toBe('connect postgresql://lootopia:[REDACTED]@localhost:5432/db failed');
  });

  it('masks every e-mail address, accented ones included', () => {
    expect(redactSensitiveText('User jane.doe+hunt@example.co.uk invited jérôme@exemple.fr.')).toBe(
      'User [EMAIL] invited [EMAIL]',
    );
  });

  it('leaves a text without secret unchanged', () => {
    const text =
      'basic validation failed\n    at run (node_modules/.pnpm/@nestjs+core@12.6.0/index.js:12:3)';

    expect(redactSensitiveText(text)).toBe(text);
  });
});
