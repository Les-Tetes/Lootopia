/*
Renewal of the session (RG-17, cahier § 8.3): the access token lives 15 minutes in memory and is lost on a
reload; `POST /auth/refresh` gives a new one from the httpOnly cookie, whose token is replaced at each use.
*/
import { API_BASE_URL, createApiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { navigation } from '@/lib/navigation';

import { endSession, startSession } from './auth-session';

import type { AuthResponse } from './auth-session';

export type RefreshOutcome = 'refreshed' | 'rejected' | 'failed';

// Its own client, without the token nor the renewal on 401: the refresh cannot call itself.
const refreshClient = createApiClient({ baseUrl: API_BASE_URL, getAccessToken: () => null });

// Shared by every tab of the browser (Web Locks API): a tab waits for the other's refresh, then sends the
// new cookie. Two refreshes with the same token would close the session (reuse detection). Web Locks exist
// in secure contexts only: in production (https) always; over plain http on a LAN address (development on a
// phone) two tabs refreshing together can still close the session.
const REFRESH_LOCK = 'lootopia-session-refresh';

async function underRefreshLock<T>(work: () => Promise<T>): Promise<T> {
  // Older browsers without Web Locks: the refresh runs at once (one tab at a time stays the usual case).
  const hasLocks = typeof navigator !== 'undefined' && 'locks' in navigator;
  return hasLocks ? await navigator.locks.request(REFRESH_LOCK, work) : await work();
}

async function requestRefresh(): Promise<RefreshOutcome> {
  try {
    startSession(
      await underRefreshLock(
        async () => await refreshClient.request<AuthResponse>('POST', '/auth/refresh'),
      ),
    );
    return 'refreshed';
  } catch (error: unknown) {
    // 401: no valid session; 403: the request did not come from the PWA. Other errors (network, 5xx, 429)
    // say nothing about the session: it is kept.
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      endSession();
      return 'rejected';
    }
    return 'failed';
  }
}

const state: {
  inFlight: Promise<RefreshOutcome> | null;
  restored: Promise<RefreshOutcome> | null;
} = { inFlight: null, restored: null };

async function refreshThenRelease(): Promise<RefreshOutcome> {
  try {
    return await requestRefresh();
  } finally {
    state.inFlight = null;
  }
}

/**
One refresh at a time: the calls made meanwhile (several requests answered 401 together) share its result.
*/
export async function refreshSession(): Promise<RefreshOutcome> {
  state.inFlight ??= refreshThenRelease();
  return await state.inFlight;
}

/**
At the first route of the page load: takes the session back after a reload, once. Without a session, the
visitor stays on the public pages.
*/
export async function restoreSession(): Promise<void> {
  state.restored ??= refreshSession();
  await state.restored;
}

/**
Renewal asked by the API client after a 401: when the session is refused, back to the login screen. A
failure that says nothing about the session (network, 5xx, 429) keeps it, without redirect: offline, the
PWA goes on with what it has in cache (cahier § 8.3, RG-07).
*/
export async function canReplayAfterRenewal(): Promise<boolean> {
  const outcome = await refreshSession();
  if (outcome === 'rejected') {
    navigation.goToLogin();
  }
  return outcome === 'refreshed';
}

/**
The call sent again after a renewal still answers 401 (session closed meanwhile): back to the login screen.
*/
export function leaveClosedSession(): void {
  endSession();
  navigation.goToLogin();
}
