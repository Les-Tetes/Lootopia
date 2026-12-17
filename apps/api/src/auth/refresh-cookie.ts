// Cookie of the refresh token (RG-17, cahier § 8.3): httpOnly, Secure, SameSite=Strict, sent back
// only to /api/v1/auth (refresh and logout, later tickets).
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
): void {
  response.cookie(REFRESH_COOKIE_NAME, refreshToken.value, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    expires: refreshToken.expiresAt,
  });
}
