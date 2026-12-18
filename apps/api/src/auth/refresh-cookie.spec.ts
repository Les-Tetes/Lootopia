import { describe, expect, it, jest } from '@jest/globals';

import {
  clearRefreshCookie,
  readRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from './refresh-cookie';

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

describe('readRefreshCookie', () => {
  it('readRefreshCookie_amongOtherCookies_returnsItsValue', () => {
    expect(readRefreshCookie('theme=dark; refresh_token=abc.def ; lang=fr')).toBe('abc.def');
  });

  it('readRefreshCookie_twoCookiesOfThatName_returnsTheFirst', () => {
    expect(readRefreshCookie('refresh_token=first; refresh_token=second')).toBe('first');
  });

  it('readRefreshCookie_noHeader_returnsUndefined', () => {
    expect(readRefreshCookie(undefined)).toBeUndefined();
  });

  it('readRefreshCookie_onlyOtherCookies_returnsUndefined', () => {
    expect(readRefreshCookie('my_refresh_token=x; refresh_token_old=y; flag')).toBeUndefined();
  });
});

describe('clearRefreshCookie', () => {
  it('clearRefreshCookie_secure_clearsWithTheAttributesItWasSetWith', () => {
    const clearCookie = jest.fn<(name: string, options: Record<string, unknown>) => void>();

    clearRefreshCookie({ cookie: jest.fn(), clearCookie }, true);

    expect(clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
    });
  });
});
