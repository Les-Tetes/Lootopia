import { afterEach, describe, expect, it } from '@jest/globals';

import { getAccessToken, setAccessToken } from '@/lib/access-token';

import { getSessionUser, homePathFor, startSession } from './auth-session';

const USER = { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] };

afterEach(() => {
  setAccessToken(null);
});

describe('startSession', () => {
  it('startSession_response_keepsTokenAndUserInMemoryOnly', () => {
    startSession({ accessToken: 'token', expiresIn: 900, user: USER });

    expect(getAccessToken()).toBe('token');
    expect(getSessionUser()).toEqual(USER);
  });

  it('getSessionUser_tokenCleared_returnsNull', () => {
    startSession({ accessToken: 'token', expiresIn: 900, user: USER });
    setAccessToken(null);

    expect(getSessionUser()).toBeNull();
  });
});

describe('homePathFor', () => {
  it.each([
    [['JOUEUR'], '/hunts'],
    [['JOUEUR', 'ORGANISATEUR'], '/organizer'],
    [['JOUEUR', 'ORGANISATEUR', 'ADMINISTRATEUR'], '/admin'],
  ])('homePathFor_%j_returns%s', (roles, path) => {
    expect(homePathFor(roles)).toBe(path);
  });
});
