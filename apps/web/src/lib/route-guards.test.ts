import { afterEach, describe, expect, it } from '@jest/globals';
import { isRedirect } from '@tanstack/react-router';

import { startSession } from '@/features/auth/auth-session';
import { setAccessToken } from '@/lib/access-token';

import { Role } from './roles';
import { redirectSignedInUser, requireRole, requireSignedInUser } from './route-guards';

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

describe('requireRole', () => {
  it('requireRole_visitor_redirectsToLogin', () => {
    expect(redirectOf(requireRole(Role.Administrator))).toBe('/login');
  });

  it('requireRole_playerOnAdministration_redirectsToTheirHome', () => {
    signIn(['JOUEUR']);

    expect(redirectOf(requireRole(Role.Administrator))).toBe('/home');
  });

  it('requireRole_playerOnOrganizerSpace_redirectsToTheirHome', () => {
    signIn(['JOUEUR']);

    expect(redirectOf(requireRole(Role.Organizer))).toBe('/home');
  });

  it('requireRole_organizerOnAdministration_redirectsToTheOrganizerSpace', () => {
    signIn(['JOUEUR', 'ORGANISATEUR']);

    expect(redirectOf(requireRole(Role.Administrator))).toBe('/organizer');
  });

  it('requireRole_administratorWithoutOrganizerOnOrganizerSpace_redirectsToAdministration', () => {
    signIn(['ADMINISTRATEUR', 'JOUEUR']);

    expect(redirectOf(requireRole(Role.Organizer))).toBe('/admin');
  });

  it('requireRole_userWithTheRole_letsThePageOpen', () => {
    signIn(['JOUEUR', 'ORGANISATEUR']);

    expect(redirectOf(requireRole(Role.Organizer))).toBeNull();
  });
});

function searchOf(guard: () => void): unknown {
  try {
    guard();
    return null;
  } catch (error: unknown) {
    return isRedirect(error) ? error.options.search : error;
  }
}

describe('requireRole denied notice', () => {
  it('requireRole_playerOnAdministration_namesTheAdministrationSpace', () => {
    signIn(['JOUEUR']);
    expect(searchOf(requireRole(Role.Administrator))).toEqual({ denied: 'admin' });
  });

  it('requireRole_playerOnOrganizerSpace_namesTheOrganizerSpace', () => {
    signIn(['JOUEUR']);
    expect(searchOf(requireRole(Role.Organizer))).toEqual({ denied: 'organizer' });
  });
});
