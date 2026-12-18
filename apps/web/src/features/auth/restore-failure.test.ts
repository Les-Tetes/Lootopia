import { describe, expect, it, jest } from '@jest/globals';

import { startSession } from './auth-session';
import { isRestoreFailed, setRestoreFailed, subscribeRestoreFailed } from './restore-failure';

// The tests run in Node: a Map stands for localStorage (startSession sets the session flag).
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
});

describe('restore failure', () => {
  it('startSession_afterAFailedRestore_clearsTheFailureAndNotifies', () => {
    setRestoreFailed(true);
    const listener = jest.fn();
    const unsubscribe = subscribeRestoreFailed(listener);

    startSession({
      accessToken: 'token',
      expiresIn: 900,
      user: { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] },
    });

    expect(isRestoreFailed()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
