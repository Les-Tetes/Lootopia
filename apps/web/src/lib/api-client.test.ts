/**
@jest-environment node
*/
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { BLOB_TIMEOUT_MS, REQUEST_TIMEOUT_MS, createApiClient, pathSegment } from './api-client';
import { ApiError } from './api-error';

const fetchMock = jest.spyOn(globalThis, 'fetch');

function clientWithToken(accessToken: string | null): ReturnType<typeof createApiClient> {
  return createApiClient({ baseUrl: '/api/v1', getAccessToken: () => accessToken });
}

function sentHeaders(): Headers {
  const init = fetchMock.mock.calls[0]?.[1];
  return new Headers(init?.headers);
}

beforeEach(() => {
  fetchMock.mockResolvedValue(Response.json({ id: 'hunt-1' }));
});

afterAll(() => {
  fetchMock.mockRestore();
});

describe('apiClient.request success', () => {
  it('request_tokenAvailable_sendsAuthorizationBearerHeader', async () => {
    await clientWithToken('access-token-1').request('GET', '/me');

    expect(sentHeaders().get('Authorization')).toBe('Bearer access-token-1');
  });

  it('request_noToken_sendsNoAuthorizationHeader', async () => {
    await clientWithToken(null).request('GET', '/hunts');

    expect(sentHeaders().has('Authorization')).toBe(false);
  });

  it('request_withBody_sendsJsonBodyAndContentType', async () => {
    await clientWithToken(null).request('POST', '/auth/login', { email: 'player@example.test' });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/login',
      expect.objectContaining({ method: 'POST', body: '{"email":"player@example.test"}' }),
    );
    expect(sentHeaders().get('Content-Type')).toBe('application/json');
  });

  it('request_formDataBody_sendsItAsIsWithoutJsonContentType', async () => {
    const form = new FormData();
    form.append('file', new Blob(['image'], { type: 'image/png' }), 'avatar.png');

    await clientWithToken('token').request('PUT', '/me/avatar', form);

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(form);
    expect(sentHeaders().has('Content-Type')).toBe(false);
  });

  it('request_okJsonResponse_returnsParsedBody', async () => {
    const actual = await clientWithToken(null).request<{ id: string }>('GET', '/hunts/hunt-1');

    expect(actual).toEqual({ id: 'hunt-1' });
  });

  it('request_emptyOkBody_returnsUndefined', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 200 }));

    const actual = await clientWithToken(null).request('PATCH', '/me', {});

    expect(actual).toBeUndefined();
  });

  it('request_noContentResponse_returnsUndefined', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    const actual = await clientWithToken(null).request('DELETE', '/me');

    expect(actual).toBeUndefined();
  });
});

describe('apiClient.request errors', () => {
  it('request_problemDetailsResponse_throwsApiErrorWithStatusCodeTitleDetailErrors', async () => {
    const problem = {
      type: 'about:blank',
      title: 'Données invalides',
      status: 400,
      detail: 'Le formulaire contient des erreurs.',
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'email', message: 'Adresse déjà utilisée.' }],
    };
    fetchMock.mockResolvedValue(
      Response.json(problem, {
        status: 400,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    );

    const actual = clientWithToken(null).request('POST', '/auth/register', {});

    await expect(actual).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Données invalides',
      detail: 'Le formulaire contient des erreurs.',
      errors: [{ field: 'email', message: 'Adresse déjà utilisée.' }],
    });
  });

  it('request_problemWithExtensionMembers_keepsThemOnTheError', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { title: 'Forbidden', status: 403, code: 'ACCOUNT_BANNED', reason: 'Triche' },
        { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );

    const actual = clientWithToken(null).request('POST', '/auth/login', {});

    await expect(actual).rejects.toMatchObject({ extensions: { reason: 'Triche' } });
  });

  it('request_nonProblemErrorResponse_throwsApiErrorWithStatusAndFallbackTitle', async () => {
    fetchMock.mockResolvedValue(
      new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' }),
    );

    const actual = clientWithToken(null).request('GET', '/hunts');

    await expect(actual).rejects.toEqual(
      new ApiError({
        status: 502,
        code: 'UNKNOWN_ERROR',
        title: 'Le serveur a répondu par une erreur (HTTP 502).',
      }),
    );
  });

  it('request_networkFailure_throwsApiErrorWithNetworkErrorCode', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const actual = clientWithToken(null).request('GET', '/hunts');

    await expect(actual).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });
});

function hangUntilAborted(): void {
  fetchMock.mockImplementation(
    async (_url, init) =>
      await new Promise<Response>((_resolve, reject) => {
        const abort = (): void => {
          reject(new DOMException('aborted', 'AbortError'));
        };
        if (init?.signal?.aborted === true) {
          abort();
        }
        init?.signal?.addEventListener('abort', abort);
      }),
  );
}

describe('apiClient.request cancellation', () => {
  it('request_noCallerSignal_sendsAbortableSignal', async () => {
    await clientWithToken(null).request('GET', '/hunts');

    const signal = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });

  it('request_callerAborts_abortsFetchAndThrowsNetworkError', async () => {
    hangUntilAborted();
    const controller = new AbortController();

    const actual = clientWithToken(null).request('GET', '/hunts', undefined, controller.signal);
    controller.abort();

    await expect(actual).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('request_callerAlreadyAborted_throwsNetworkError', async () => {
    hangUntilAborted();
    const controller = new AbortController();
    controller.abort();

    const actual = clientWithToken(null).request('GET', '/hunts', undefined, controller.signal);

    await expect(actual).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('request_formDataBody_waitsPastTheJsonTimeoutUntilTheUploadTimeout', async () => {
    jest.useFakeTimers();
    try {
      hangUntilAborted();
      const form = new FormData();
      form.append('file', new Blob(['image'], { type: 'image/png' }), 'avatar.png');
      const signalOf = (): AbortSignal | null | undefined => fetchMock.mock.calls[0]?.[1]?.signal;

      const actual = clientWithToken('token').request('PUT', '/me/avatar', form);
      const assertion = expect(actual).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
      jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
      const isAbortedAtJsonTimeout = signalOf()?.aborted;
      jest.advanceTimersByTime(BLOB_TIMEOUT_MS - REQUEST_TIMEOUT_MS);

      await assertion;
      expect(isAbortedAtJsonTimeout).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('request_noAnswerBeforeTimeout_throwsNetworkError', async () => {
    jest.useFakeTimers();
    try {
      hangUntilAborted();

      const actual = clientWithToken(null).request('GET', '/hunts');
      const assertion = expect(actual).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
      jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);

      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('apiClient.request unexpected bodies', () => {
  it('request_okBodyNotJson_throwsApiErrorWithInvalidResponseCode', async () => {
    fetchMock.mockResolvedValue(new Response('<!doctype html>', { status: 200 }));

    const actual = clientWithToken(null).request('GET', '/hunts');

    await expect(actual).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
      code: 'INVALID_RESPONSE',
    });
  });

  it('request_problemWithMalformedErrorsItem_keepsCodeDetailAndValidErrors', async () => {
    const problem = {
      title: 'Conflit',
      detail: 'La chasse est verrouillée.',
      code: 'HUNT_LOCKED',
      errors: [{ field: 'name' }, { field: 'startsAt', message: 'Date passée.' }],
    };
    fetchMock.mockResolvedValue(
      Response.json(problem, {
        status: 409,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    );

    const actual = clientWithToken(null).request('PUT', '/hunts/hunt-1', {});

    await expect(actual).rejects.toMatchObject({
      code: 'HUNT_LOCKED',
      detail: 'La chasse est verrouillée.',
      errors: [{ field: 'startsAt', message: 'Date passée.' }],
    });
  });

  it('request_problemBodyStatusDiffers_keepsHttpStatus', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ status: 400, code: 'SESSION_EXPIRED' }, { status: 401 }),
    );

    const actual = clientWithToken(null).request('GET', '/me');

    await expect(actual).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
  });

  it('request_jsonErrorBodyUnreadable_throwsApiErrorWithUnknownCode', async () => {
    fetchMock.mockResolvedValue(
      new Response('{not json', {
        status: 500,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    );

    const actual = clientWithToken(null).request('GET', '/hunts');

    await expect(actual).rejects.toMatchObject({ status: 500, code: 'UNKNOWN_ERROR' });
  });
});

describe('apiClient.request body read failure', () => {
  it('request_okBodyReadFails_throwsNetworkError', async () => {
    const response = new Response('{"id":"hunt-1"}', { status: 200 });
    jest.spyOn(response, 'text').mockRejectedValue(new DOMException('aborted', 'AbortError'));
    fetchMock.mockResolvedValue(response);

    const actual = clientWithToken(null).request('GET', '/hunts');

    await expect(actual).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });
});

describe('apiClient same-origin guard', () => {
  it('createApiClient_absoluteBaseUrl_throwsTypeError', () => {
    expect(() =>
      createApiClient({ baseUrl: 'https://evil.example/api', getAccessToken: () => 'token' }),
    ).toThrow(TypeError);
  });

  it('createApiClient_protocolRelativeBaseUrl_throwsTypeError', () => {
    expect(() =>
      createApiClient({ baseUrl: '//evil.example/api', getAccessToken: () => 'token' }),
    ).toThrow(TypeError);
  });

  it.each([
    ['without a leading slash', '.evil.example/hunts'],
    ['protocol-relative', '//evil.example/hunts'],
    ['with a backslash', '/\\evil.example/hunts'],
    ['with a dot-dot segment', '/hunts/../users/42'],
    ['with an encoded dot-dot segment', '/hunts/%2E%2e/users/42'],
  ])('request_unsafePath_rejectsWithoutFetch (%s)', async (_case, path) => {
    const actual = clientWithToken('access-token-1').request('DELETE', path);

    await expect(actual).rejects.toThrow(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('request_pathWithQueryString_isSent', async () => {
    await clientWithToken(null).request('GET', '/hunts?page=2&sort=name');

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/hunts?page=2&sort=name', expect.anything());
  });

  it('pathSegment_valueWithSlashesAndQuery_encodesThem', () => {
    expect(pathSegment('a/b?c#d')).toBe('a%2Fb%3Fc%23d');
  });
});

describe('apiClient access token', () => {
  it('request_tokenNotValidInHeader_throwsApiErrorWithoutFetch', async () => {
    const actual = clientWithToken('token\nX-Injected: 1').request('GET', '/me');

    await expect(actual).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'INVALID_ACCESS_TOKEN',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
