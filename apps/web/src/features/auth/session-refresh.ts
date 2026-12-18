/*
Renewal of the session (RG-17, cahier § 8.3): the access token lives 15 minutes in memory and is lost on a
reload; `POST /auth/refresh` gives a new one from the httpOnly cookie, whose token is replaced at each use.
*/
import { API_BASE_URL, createApiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { navigation } from '@/lib/navigation';

import { endSession, getSessionUser, startSession } from './auth-session';
import { hasSessionHint } from './session-hint';

import type { AuthResponse } from './auth-session';

export type RefreshOutcome = 'refreshed' | 'rejected' | 'failed';
type RestoreOutcome = RefreshOutcome | 'anonymous';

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

/*
The other tabs of the browser learn at once that the session ended (refused refresh, token reused), instead of
showing a signed-in screen until their next call fails. `BroadcastChannel` is missing from very old browsers.
*/
const SESSION_CHANNEL = 'lootopia-session';
const SESSION_ENDED = 'ended';

const channel: { current: BroadcastChannel | null } = { current: null };

function openChannel(): void {
  if (typeof BroadcastChannel === 'undefined' || channel.current !== null) {
    return;
  }
  channel.current = new BroadcastChannel(SESSION_CHANNEL);
  channel.current.addEventListener('message', (event: MessageEvent) => {
    if (event.data !== SESSION_ENDED || getSessionUser() === null) {
      return;
    }
    endSession();
    navigation.goToLogin();
  });
}

function announceSessionEnd(): void {
  openChannel();
  channel.current?.postMessage(SESSION_ENDED);
}

/*
The restore failed for a reason that says nothing about the session (network, 5xx, 429): the screens show
the visitor state, so the user is told and can retry (also automatically when the network comes back).
*/
const restoreFailure: { failed: boolean; listeners: Set<() => void> } = {
  failed: false,
  listeners: new Set(),
};

function setRestoreFailed(isFailed: boolean): void {
  if (restoreFailure.failed === isFailed) {
    return;
  }
  restoreFailure.failed = isFailed;
  for (const listener of restoreFailure.listeners) {
    listener();
  }
}

export function subscribeRestoreFailed(listener: () => void): () => void {
  restoreFailure.listeners.add(listener);
  return () => {
    restoreFailure.listeners.delete(listener);
  };
}

export function isRestoreFailed(): boolean {
  return restoreFailure.failed;
}

async function requestRefresh(): Promise<RefreshOutcome> {
  try {
    startSession(
      await underRefreshLock(
        async () => await refreshClient.request<AuthResponse>('POST', '/auth/refresh'),
      ),
    );
    setRestoreFailed(false);
    return 'refreshed';
  } catch (error: unknown) {
    // 401: no valid session; 403: the request did not come from the PWA. Other errors (network, 5xx, 429)
    // say nothing about the session: it is kept.
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      endSession();
      announceSessionEnd();
      return 'rejected';
    }
    return 'failed';
  }
}

const state: {
  inFlight: Promise<RefreshOutcome> | null;
  restored: Promise<RestoreOutcome> | null;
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
At the first route of the page load: takes the session back after a reload, once. A visitor who never signed
in on this browser (no flag) is not asked anything and stays on the public pages.
*/
export async function restoreSession(): Promise<void> {
  openChannel();
  // Only the first route of the page load: a sign-in made since then must not be renewed again.
  state.restored ??= hasSessionHint() ? refreshSession() : Promise.resolve('anonymous');
  if ((await state.restored) === 'failed') {
    setRestoreFailed(true);
  }
}

/**
The retry offered after a failed restore: the same refresh, never blocking a page.
*/
export async function retryRestore(): Promise<void> {
  const outcome = await refreshSession();
  state.restored = Promise.resolve(outcome);
  setRestoreFailed(outcome === 'failed');
}

/**
Renewal asked by the API client after a 401: when the session is refused, back to the login screen. A
failure that says nothing about the session (network, 5xx, 429) keeps it, without redirect: offline, the
PWA goes on with what it has in cache (cahier § 8.3, RG-07). A visitor who never signed in is not sent to
the login screen by a refused public call, and is not asked to renew anything.
*/
export async function canReplayAfterRenewal(): Promise<boolean> {
  const wasSignedIn = getSessionUser() !== null || hasSessionHint();
  if (!wasSignedIn) {
    return false;
  }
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
  announceSessionEnd();
  navigation.goToLogin();
}
