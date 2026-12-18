import { getAccessToken, setAccessToken } from '@/lib/access-token';

import { setRestoreFailed } from './restore-failure';
import { clearSessionHint, markSessionHint } from './session-hint';

/**
User of the open session, as the API returns it after a sign-up or a login.
*/
export interface SessionUser {
  id: string;
  nickname: string;
  roles: readonly string[];
}

/**
Body of `POST /auth/register`, `POST /auth/login` and `POST /auth/refresh`; the refresh token stays in its httpOnly cookie.
*/
export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

/*
In memory only, like the access token (cahier § 8.3): a reload forgets both, and the PWA gets them back from
`POST /auth/refresh` (session-refresh.ts).
*/
const session: { user: SessionUser | null } = { user: null };

export function startSession(response: AuthResponse): void {
  setAccessToken(response.accessToken);
  session.user = response.user;
  markSessionHint();
  // A session is open (login, sign-up or renewal): the notice of a failed restore no longer applies.
  setRestoreFailed(false);
}

// The session was refused (expired, revoked, token reused): nothing of it stays in memory.
export function endSession(): void {
  setAccessToken(null);
  session.user = null;
  clearSessionHint();
}

export function getSessionUser(): SessionUser | null {
  return getAccessToken() === null ? null : session.user;
}

/**
Home of the highest role (CU1.2); the player lands on the catalogue (CU1.1). Ticket P001-014 owns the role rules.
*/
export function homePathFor(roles: readonly string[]): '/admin' | '/organizer' | '/hunts' {
  if (roles.includes('ADMINISTRATEUR')) {
    return '/admin';
  }
  return roles.includes('ORGANISATEUR') ? '/organizer' : '/hunts';
}
