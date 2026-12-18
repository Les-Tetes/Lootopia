// Cookie of the refresh token (RG-17, cahier § 8.3): httpOnly, SameSite=Strict, sent back only to
// /api/v1/auth (refresh and logout, later tickets). Secure unless NODE_ENV is development or test:
// there the PWA may be opened over plain http on a LAN address (phone), where a Secure cookie is dropped.
import type { OpenedSession } from './auth.service';

export const REFRESH_COOKIE_NAME = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

// The part of the Express response used here (no dependency on @types/express).
export interface CookieResponse {
  cookie: (name: string, value: string, options: Record<string, unknown>) => unknown;
  clearCookie: (name: string, options: Record<string, unknown>) => unknown;
}

function cookieOptions(isSecure: boolean): Record<string, unknown> {
  return { httpOnly: true, secure: isSecure, sameSite: 'strict', path: REFRESH_COOKIE_PATH };
}

/*
Value of the refresh cookie in the Cookie header, or undefined. Read here rather than with a cookie
parser: the API reads this one cookie only, on /auth/refresh (and /auth/logout, P001-013). With
several cookies of that name, the first one is kept (the browser sends the most specific path first).
*/
export function readRefreshCookie(cookieHeader: string | undefined): string | undefined {
  const pairs = cookieHeader?.split(';') ?? [];
  for (const pair of pairs) {
    const separator = pair.indexOf('=');
    if (separator !== -1 && pair.slice(0, separator).trim() === REFRESH_COOKIE_NAME) {
      return pair.slice(separator + 1).trim();
    }
  }
  return undefined;
}

// The same attributes as when it was set, otherwise the browser keeps it.
export function clearRefreshCookie(response: CookieResponse, isSecure: boolean): void {
  response.clearCookie(REFRESH_COOKIE_NAME, cookieOptions(isSecure));
}

export function setRefreshCookie(
  response: Pick<CookieResponse, 'cookie'>,
  refreshToken: OpenedSession['refreshToken'],
  isSecure: boolean,
): void {
  response.cookie(REFRESH_COOKIE_NAME, refreshToken.value, {
    ...cookieOptions(isSecure),
    expires: refreshToken.expiresAt,
  });
}
