import { afterAll, describe, expect, it, jest } from '@jest/globals';

import { setAccessToken } from '@/lib/access-token';

import { isRestoreFailed } from './restore-failure';
import { markSessionHint } from './session-hint';
import { refreshSession, restoreSession, retryRestore } from './session-refresh';

// Its own file: the "first restore of the page load" state lives in the module, one per test file.
const storage = new Map<string, string>();
Object.defineProperties(globalThis, {
  localStorage: {
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  },
  BroadcastChannel: { value: undefined },
});
const fetchMock = jest.spyOn(globalThis, 'fetch');

const USER = { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] };

function refreshed(): Response {
  return Response.json({ accessToken: 'new-token', expiresIn: 900, user: USER });
}

afterAll(() => {
  setAccessToken(null);
  fetchMock.mockRestore();
});

describe('failed restore, then the session comes back', () => {
  it('restoreSession_failedThenRenewedOnA401_doesNotShowTheFailureAgainOnTheNextNavigation', async () => {
    markSessionHint();
    fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(refreshed());
    await restoreSession();
    const isFailedAfterLoad = isRestoreFailed();

    await refreshSession();
    await restoreSession();

    expect(isFailedAfterLoad).toBe(true);
    expect(isRestoreFailed()).toBe(false);
  });

  it('retryRestore_sessionBack_returnsRefreshed', async () => {
    fetchMock.mockResolvedValueOnce(refreshed());

    await expect(retryRestore()).resolves.toBe('refreshed');
  });
});
