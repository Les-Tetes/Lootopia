import { getAccessToken, setAccessToken } from '@/lib/access-token';
import { Role } from '@/lib/roles';

/**
User of the open session, as the API returns it after a sign-up or a login.
*/
export interface SessionUser {
  id: string;
  nickname: string;
  roles: readonly string[];
}

/**
Body of `POST /auth/register` and `POST /auth/login`; the refresh token stays in its httpOnly cookie.
*/
export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

/*
In memory only, like the access token (cahier § 8.3): a reload forgets both (refresh: ticket P001-011).
*/
const session: { user: SessionUser | null } = { user: null };

export function startSession(response: AuthResponse): void {
  setAccessToken(response.accessToken);
  session.user = response.user;
}

export function getSessionUser(): SessionUser | null {
  return getAccessToken() === null ? null : session.user;
}

/**
Home of the highest role (CU1.2); the player lands on their home (mockup J03).
*/
export function homePathFor(roles: readonly string[]): '/admin' | '/organizer' | '/home' {
  if (roles.includes(Role.Administrator)) {
    return '/admin';
  }
  return roles.includes(Role.Organizer) ? '/organizer' : '/home';
}
