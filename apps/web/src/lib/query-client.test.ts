import { describe, expect, it } from '@jest/globals';

import { ApiError } from './api-error';
import { createQueryClient, shouldRetry } from './query-client';

function apiError(status: number): ApiError {
  return new ApiError({ status, code: 'ANY', title: 'Erreur' });
}

describe('shouldRetry', () => {
  it('shouldRetry_timeoutOrTooManyRequests_retries', () => {
    expect(shouldRetry(0, apiError(408))).toBe(true);
    expect(shouldRetry(0, apiError(429))).toBe(true);
  });

  it('shouldRetry_invalidResponse_doesNotRetry', () => {
    expect(
      shouldRetry(
        0,
        new ApiError({ status: 200, code: 'INVALID_RESPONSE', title: 'Réponse invalide' }),
      ),
    ).toBe(false);
  });

  it('shouldRetry_clientError_doesNotRetry', () => {
    expect(shouldRetry(0, apiError(404))).toBe(false);
    expect(shouldRetry(0, apiError(403))).toBe(false);
  });

  it('shouldRetry_serverError_retriesTwice', () => {
    expect(shouldRetry(0, apiError(503))).toBe(true);
    expect(shouldRetry(1, apiError(503))).toBe(true);
    expect(shouldRetry(2, apiError(503))).toBe(false);
  });

  it('shouldRetry_networkError_retries', () => {
    expect(shouldRetry(0, apiError(0))).toBe(true);
  });

  it('shouldRetry_unknownError_retries', () => {
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
  });
});

describe('createQueryClient', () => {
  it('createQueryClient_default_setsMobileFriendlyQueryOptions', () => {
    const options = createQueryClient().getDefaultOptions().queries;

    expect(options).toMatchObject({
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      retry: shouldRetry,
    });
  });
});
