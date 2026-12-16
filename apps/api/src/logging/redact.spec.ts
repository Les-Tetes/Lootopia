import { describe, expect, it } from '@jest/globals';

import { redactSensitiveText } from './redact';

describe('redactSensitiveText', () => {
  it.each([
    ['password=hunter2 next', 'password=[REDACTED] next'],
    ['{"password":"hunter2"}', '{"password":[REDACTED]'],
    ['newPassword: hunter2', 'newPassword: [REDACTED]'],
    ['accessToken = abc.def.ghi', 'accessToken = [REDACTED]'],
    ["{ refresh_token: 'abc' }", '{ refresh_token: [REDACTED] }'],
    ['JWT_SECRET=s3cret', 'JWT_SECRET=[REDACTED]'],
    ['Cookie: session=abc', 'Cookie: [REDACTED]'],
  ])('masks the value of a secret key in %j', (text, expected) => {
    expect(redactSensitiveText(text)).toBe(expected);
  });

  it.each([
    ['Authorization: Bearer abc.def.ghi', 'Authorization: [REDACTED] [REDACTED]'],
    ['sent Basic dXNlcjpwYXNz to the server', 'sent Basic [REDACTED] to the server'],
  ])('masks the credentials of an authorization scheme in %j', (text, expected) => {
    expect(redactSensitiveText(text)).toBe(expected);
  });

  it('masks every e-mail address', () => {
    expect(
      redactSensitiveText('User jane.doe+hunt@example.co.uk invited bob@lootopia.example.'),
    ).toBe('User [EMAIL] invited [EMAIL]');
  });

  it('leaves a text without secret unchanged', () => {
    const text = 'Error: disk full\n    at write (file.ts:12:3) @ 10:42';

    expect(redactSensitiveText(text)).toBe(text);
  });
});
