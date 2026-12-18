import { afterEach, describe, expect, it } from '@jest/globals';
import { isRedirect } from '@tanstack/react-router';

import { startSession } from '@/features/auth/auth-session';
import { setAccessToken } from '@/lib/access-token';

import { redirectSignedInUser, requireSignedInUser } from './route-guards';

function signIn(roles: string[]): void {
  startSession({
    accessToken: 'token',
    expiresIn: 900,
    user: { id: 'user-1', nickname: 'Kim', roles },
  });
}

// The path a guard redirects to, or null when it lets the page open.
function redirectOf(guard: () => void): unknown {
  try {
    guard();
    return null;
  } catch (error: unknown) {
    return isRedirect(error) ? error.options.to : error;
  }
}

afterEach(() => {
  setAccessToken(null);
});

describe('redirectSignedInUser', () => {
  it('redirectSignedInUser_visitor_letsThePageOpen', () => {
    expect(redirectOf(redirectSignedInUser)).toBeNull();
  });

  it('redirectSignedInUser_signedInPlayer_redirectsToTheirHome', () => {
    signIn(['JOUEUR']);

    expect(redirectOf(redirectSignedInUser)).toBe('/home');
  });

  it('redirectSignedInUser_signedInOrganizer_redirectsToTheOrganizerSpace', () => {
    signIn(['JOUEUR', 'ORGANISATEUR']);

    expect(redirectOf(redirectSignedInUser)).toBe('/organizer');
  });
});

describe('requireSignedInUser', () => {
  it('requireSignedInUser_visitor_redirectsToLogin', () => {
    expect(redirectOf(requireSignedInUser)).toBe('/login');
  });

  it('requireSignedInUser_signedInPlayer_letsThePageOpen', () => {
    signIn(['JOUEUR']);

    expect(redirectOf(requireSignedInUser)).toBeNull();
  });
});
