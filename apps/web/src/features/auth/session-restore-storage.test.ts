import { afterAll, describe, expect, it, jest } from '@jest/globals';

import { setAccessToken } from '@/lib/access-token';

import { getSessionUser } from './auth-session';
import { restoreSession } from './session-refresh';

// Its own file: storage blocked (private mode, disabled), and the restore state of the module.
Object.defineProperties(globalThis, {
  localStorage: {
    get: () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    },
  },
  BroadcastChannel: { value: undefined },
});
const fetchMock = jest.spyOn(globalThis, 'fetch');

const USER = { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] };

afterAll(() => {
  setAccessToken(null);
  fetchMock.mockRestore();
});

describe('restoreSession with storage blocked', () => {
  it('restoreSession_storageUnavailable_stillTriesTheRefresh', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ accessToken: 'new-token', expiresIn: 900, user: USER }),
    );

    await restoreSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getSessionUser()).toEqual(USER);
  });
});
