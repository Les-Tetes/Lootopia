import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { getAccessToken, setAccessToken } from '@/lib/access-token';
import { navigation } from '@/lib/navigation';

import { getSessionUser, startSession } from './auth-session';
import { isRestoreFailed } from './restore-failure';
import { hasSessionHint, markSessionHint } from './session-hint';
import {
  canReplayAfterRenewal,
  leaveClosedSession,
  refreshSession,
  restoreSession,
  retryRestore,
} from './session-refresh';

// The tests run in Node: a Map stands for localStorage and a recorder for BroadcastChannel.
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  },
});

const posted: unknown[] = [];
const channels: FakeChannel[] = [];
class FakeChannel {
  private listener: ((event: MessageEvent) => void) | null = null;
  public constructor() {
    channels.push(this);
  }
  public addEventListener(_type: string, listener: (event: MessageEvent) => void): void {
    this.listener = listener;
  }
  public postMessage(message: unknown): void {
    posted.push(message);
  }
  public receive(data: unknown): void {
    this.listener?.({ data } as MessageEvent);
  }
}
Object.defineProperty(globalThis, 'BroadcastChannel', { value: FakeChannel });

const USER = { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] };
const fetchMock = jest.spyOn(globalThis, 'fetch');
const goToLogin = jest.spyOn(navigation, 'goToLogin').mockImplementation(() => {
  // No navigation in the tests.
});

function refreshed(): Response {
  return Response.json({ accessToken: 'new-token', expiresIn: 900, user: USER });
}

function refused(status: number): Response {
  return Response.json(
    { status, code: 'UNAUTHENTICATED' },
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  );
}

beforeEach(() => {
  storage.clear();
  posted.length = 0;
  fetchMock.mockReset();
  goToLogin.mockClear();
});

afterEach(() => {
  setAccessToken(null);
});

afterAll(() => {
  fetchMock.mockRestore();
  goToLogin.mockRestore();
});

describe('restoreSession (page load)', () => {
  it('restoreSession_calledTwice_refreshesOnceAndStartsTheSession', async () => {
    markSessionHint();
    fetchMock.mockResolvedValue(refreshed());

    await restoreSession();
    await restoreSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/refresh',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(getSessionUser()).toEqual(USER);
  });
});

describe('restore failure and retry', () => {
  it('retryRestore_afterNetworkFailureThenSuccess_clearsTheFailure', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(refreshed());

    await retryRestore();
    const isFailedAfterOffline = isRestoreFailed();
    await retryRestore();

    expect(isFailedAfterOffline).toBe(true);
    expect(isRestoreFailed()).toBe(false);
    expect(getSessionUser()).toEqual(USER);
  });

  it('retryRestore_refused_isNotAFailureAndClearsTheHint', async () => {
    markSessionHint();
    fetchMock.mockResolvedValue(refused(401));

    await retryRestore();

    expect(isRestoreFailed()).toBe(false);
    expect(hasSessionHint()).toBe(false);
  });
});

describe('session end shared between tabs', () => {
  it('refreshSession_refused_tellsTheOtherTabs', async () => {
    fetchMock.mockResolvedValue(refused(401));

    await refreshSession();

    expect(posted).toEqual(['ended']);
  });

  it('leaveClosedSession_session_tellsTheOtherTabs', () => {
    leaveClosedSession();

    expect(posted).toEqual(['ended']);
  });

  it('message_endedWhileSignedIn_endsTheSessionAndGoesToLogin', async () => {
    await restoreSession();
    startSession({ accessToken: 'token', expiresIn: 900, user: USER });

    channels[0]?.receive('ended');

    expect(getSessionUser()).toBeNull();
    expect(goToLogin).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ended', false],
    ['other', true],
  ])('message_%s_withoutAUserOrUnknown_doesNothing', async (message, isSignedIn) => {
    await restoreSession();
    if (isSignedIn) {
      startSession({ accessToken: 'token', expiresIn: 900, user: USER });
    }

    channels[0]?.receive(message);

    expect(goToLogin).not.toHaveBeenCalled();
  });
});

describe('refreshSession', () => {
  it('refreshSession_200_keepsTheNewTokenInMemory', async () => {
    fetchMock.mockResolvedValue(refreshed());

    await expect(refreshSession()).resolves.toBe('refreshed');
    expect(getAccessToken()).toBe('new-token');
  });

  it('refreshSession_sentWithoutAuthorizationHeader', async () => {
    startSession({ accessToken: 'old-token', expiresIn: 900, user: USER });
    fetchMock.mockResolvedValue(refreshed());

    await refreshSession();

    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
  });

  it.each([401, 403])('refreshSession_%i_endsTheSession', async (status) => {
    startSession({ accessToken: 'old-token', expiresIn: 900, user: USER });
    fetchMock.mockResolvedValue(refused(status));

    await expect(refreshSession()).resolves.toBe('rejected');
    expect(getAccessToken()).toBeNull();
    expect(getSessionUser()).toBeNull();
  });

  it('refreshSession_networkError_keepsTheSession', async () => {
    startSession({ accessToken: 'old-token', expiresIn: 900, user: USER });
    fetchMock.mockRejectedValue(new TypeError('offline'));

    await expect(refreshSession()).resolves.toBe('failed');
    expect(getAccessToken()).toBe('old-token');
  });

  it('refreshSession_concurrentCalls_sendOneRequest', async () => {
    fetchMock.mockResolvedValue(refreshed());

    const outcomes = await Promise.all([refreshSession(), refreshSession(), refreshSession()]);

    expect(outcomes).toEqual(['refreshed', 'refreshed', 'refreshed']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refreshSession_afterAFinishedRefresh_sendsANewRequest', async () => {
    fetchMock.mockImplementation(async () => {
      await Promise.resolve();
      return refreshed();
    });

    await refreshSession();
    await refreshSession();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('canReplayAfterRenewal (401 of a call)', () => {
  it('canReplayAfterRenewal_visitorNeverSignedIn_sendsNothingAndStaysOnThePage', async () => {
    await expect(canReplayAfterRenewal()).resolves.toBe(false);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(goToLogin).not.toHaveBeenCalled();
  });

  it('canReplayAfterRenewal_refreshed_returnsTrueWithoutRedirect', async () => {
    markSessionHint();
    fetchMock.mockResolvedValue(refreshed());

    await expect(canReplayAfterRenewal()).resolves.toBe(true);
    expect(goToLogin).not.toHaveBeenCalled();
  });

  it('canReplayAfterRenewal_refused_redirectsToLogin', async () => {
    markSessionHint();
    fetchMock.mockResolvedValue(refused(401));

    await expect(canReplayAfterRenewal()).resolves.toBe(false);
    expect(goToLogin).toHaveBeenCalledTimes(1);
  });

  it('canReplayAfterRenewal_networkError_returnsFalseWithoutRedirect', async () => {
    markSessionHint();
    fetchMock.mockRejectedValue(new TypeError('offline'));

    await expect(canReplayAfterRenewal()).resolves.toBe(false);
    expect(goToLogin).not.toHaveBeenCalled();
  });
});

describe('leaveClosedSession (401 after a renewal)', () => {
  it('leaveClosedSession_session_endsItAndRedirectsToLogin', () => {
    startSession({ accessToken: 'token', expiresIn: 900, user: USER });

    leaveClosedSession();

    expect(getSessionUser()).toBeNull();
    expect(goToLogin).toHaveBeenCalledTimes(1);
  });
});
