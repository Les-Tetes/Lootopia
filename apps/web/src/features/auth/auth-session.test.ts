import { afterEach, describe, expect, it } from '@jest/globals';

import { getAccessToken, setAccessToken } from '@/lib/access-token';
import { Role } from '@/lib/roles';

import { getSessionUser, homePathFor, startSession } from './auth-session';

const USER = { id: 'user-1', nickname: 'Explorer', role: Role.Player };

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
    [Role.Player, '/home'],
    [Role.Organizer, '/organizer'],
    [Role.Administrator, '/admin'],
  ])('homePathFor_role%j_returns%s', (role, path) => {
    expect(homePathFor(role)).toBe(path);
  });
});
