/**
@jest-environment node
*/
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { BLOB_TIMEOUT_MS, REQUEST_TIMEOUT_MS, createApiClient } from './api-client';

const fetchMock = jest.spyOn(globalThis, 'fetch');
const client = createApiClient({ baseUrl: '/api/v1', getAccessToken: () => 'access-token-1' });

function sentHeaders(): Headers {
  return new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
}

function hangUntilAborted(): void {
  fetchMock.mockImplementation(
    async (_input, init) =>
      await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new Error('aborted'));
        });
      }),
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(
    new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } }),
  );
});

afterAll(() => {
  fetchMock.mockRestore();
});

describe('apiClient.requestBlob', () => {
  it('requestBlob_protectedImage_sendsBearerTokenAndReturnsTheBytes', async () => {
    const blob = await client.requestBlob('/files/file-1');

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/files/file-1');
    expect(sentHeaders().get('Authorization')).toBe('Bearer access-token-1');
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(3);
  });

  it('requestBlob_refusedFile_throwsApiErrorWithStatus', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { status: 404, title: 'Not Found', code: 'NOT_FOUND' },
        { status: 404, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );

    await expect(client.requestBlob('/files/file-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('requestBlob_unsafePath_throwsTypeErrorWithoutFetch', async () => {
    await expect(client.requestBlob('//evil.example/x')).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('timeout', () => {
    it('requestBlob_slowDownloadBeyondJsonTimeout_isNotAborted', async () => {
      jest.useFakeTimers();
      try {
        hangUntilAborted();
        const actual = client.requestBlob('/files/file-1');
        const outcome = { isSettled: false };
        const watched = (async (): Promise<Blob> => {
          try {
            return await actual;
          } finally {
            outcome.isSettled = true;
          }
        })();

        await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 1);

        expect(outcome.isSettled).toBe(false);
        const signal = fetchMock.mock.calls[0]?.[1]?.signal;
        expect(signal?.aborted).toBe(false);
        const assertion = expect(watched).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
        await jest.advanceTimersByTimeAsync(BLOB_TIMEOUT_MS);
        await assertion;
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
