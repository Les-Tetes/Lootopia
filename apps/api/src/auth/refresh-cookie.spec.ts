import { describe, expect, it, jest } from '@jest/globals';

import { REFRESH_COOKIE_NAME, setRefreshCookie } from './refresh-cookie';

const TOKEN = { value: 'refresh-token', hash: 'hash', expiresAt: new Date('2027-01-16T10:00:00Z') };

function cookieOptions(isSecure: boolean): Record<string, unknown> | undefined {
  const cookie = jest.fn<(name: string, value: string, options: Record<string, unknown>) => void>();
  setRefreshCookie({ cookie }, TOKEN, isSecure);
  expect(cookie.mock.calls[0]?.[0]).toBe(REFRESH_COOKIE_NAME);
  return cookie.mock.calls[0]?.[2];
}

describe('setRefreshCookie', () => {
  it('setRefreshCookie_production_setsSecureHttpOnlyStrictCookie', () => {
    expect(cookieOptions(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      expires: TOKEN.expiresAt,
    });
  });

  it('setRefreshCookie_development_setsCookieWithoutSecure', () => {
    expect(cookieOptions(false)).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: 'strict',
    });
  });
});
