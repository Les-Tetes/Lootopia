// Cookie of the refresh token (RG-17, cahier § 8.3): httpOnly, SameSite=Strict, sent back only to
// /api/v1/auth (refresh and logout, later tickets). Secure unless NODE_ENV is development or test:
// there the PWA may be opened over plain http on a LAN address (phone), where a Secure cookie is dropped.
import type { OpenedSession } from './auth.service';

export const REFRESH_COOKIE_NAME = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

// The part of the Express response used here (no dependency on @types/express).
export interface CookieResponse {
  cookie: (name: string, value: string, options: Record<string, unknown>) => unknown;
}

export function setRefreshCookie(
  response: CookieResponse,
  refreshToken: OpenedSession['refreshToken'],
  isSecure: boolean,
): void {
  response.cookie(REFRESH_COOKIE_NAME, refreshToken.value, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    expires: refreshToken.expiresAt,
  });
}
