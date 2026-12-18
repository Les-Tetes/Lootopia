import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { getAccessToken, setAccessToken } from '@/lib/access-token';
import { navigation } from '@/lib/navigation';

import { getSessionUser, startSession } from './auth-session';
import {
  canReplayAfterRenewal,
  leaveClosedSession,
  refreshSession,
  restoreSession,
} from './session-refresh';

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
  it('canReplayAfterRenewal_refreshed_returnsTrueWithoutRedirect', async () => {
    fetchMock.mockResolvedValue(refreshed());

    await expect(canReplayAfterRenewal()).resolves.toBe(true);
    expect(goToLogin).not.toHaveBeenCalled();
  });

  it('canReplayAfterRenewal_refused_redirectsToLogin', async () => {
    fetchMock.mockResolvedValue(refused(401));

    await expect(canReplayAfterRenewal()).resolves.toBe(false);
    expect(goToLogin).toHaveBeenCalledTimes(1);
  });

  it('canReplayAfterRenewal_networkError_returnsFalseWithoutRedirect', async () => {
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
