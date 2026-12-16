import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api-error';

const MAX_RETRIES = 2;
const STALE_TIME_MS = 30_000;

/**
Retries only failures that can go away by themselves (network, timeout, 5xx, 408, 429): another 4xx answer or an
unreadable body (`INVALID_RESPONSE`) would be the same again.
*/
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) {
    return false;
  }
  if (!(error instanceof ApiError)) {
    return true;
  }
  const isRetryableClientError = error.status === 408 || error.status === 429;
  const isFinalClientError = error.status >= 400 && error.status < 500 && !isRetryableClientError;
  return !isFinalClientError && error.code !== 'INVALID_RESPONSE';
}

/**
Defaults tuned for mobile: no refetch each time the player comes back to the app, and fewer useless retries.
*/
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: STALE_TIME_MS, refetchOnWindowFocus: false, retry: shouldRetry },
    },
  });
}
