import { afterAll, describe, expect, it, jest } from '@jest/globals';

import { getSessionUser } from './auth-session';
import { markSessionHint } from './session-hint';
import { restoreSession } from './session-refresh';

// Its own file: the "first route of the page load" state lives in the module, one per test file.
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

afterAll(() => {
  fetchMock.mockRestore();
});

describe('restoreSession for a visitor who never signed in', () => {
  it('restoreSession_noSessionHint_sendsNothing', async () => {
    await restoreSession();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(getSessionUser()).toBeNull();
  });

  it('restoreSession_signedInSinceThePageLoaded_isNotRenewedAgain', async () => {
    markSessionHint();

    await restoreSession();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
