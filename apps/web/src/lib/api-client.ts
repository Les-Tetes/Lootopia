import { ApiError, parseProblemDetails, toFieldErrors } from './api-error';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientOptions {
  /**
  Prefix of every route, for example `/api/v1`.
  */
  baseUrl: string;
  /**
  Returns the current access token, or `null` when the user is not signed in.
  */
  getAccessToken: () => string | null;
}

export interface ApiClient {
  /**
  `signal` lets the caller cancel the call (TanStack Query passes its own); every call also stops after `REQUEST_TIMEOUT_MS`.
  */
  request: <T>(method: HttpMethod, path: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
}

/**
A stalled connection ends in a `NETWORK_ERROR` instead of a loading state that never stops.
*/
export const REQUEST_TIMEOUT_MS = 15_000;

const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const INVALID_RESPONSE_CODE = 'INVALID_RESPONSE';

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/*
A 2xx response without a body (204, or 200/201 with an empty body) gives `undefined`;
a body that is not JSON becomes an ApiError, so callers handle a single error type.
*/
async function readSuccessBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError({
      status: response.status,
      code: INVALID_RESPONSE_CODE,
      title: 'La réponse du serveur est illisible.',
    });
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const fallback = {
    status: response.status,
    code: UNKNOWN_ERROR_CODE,
    title: `Le serveur a répondu par une erreur (HTTP ${String(response.status)}).`,
  };
  const contentType = response.headers.get('Content-Type') ?? '';
  if (!contentType.includes('json')) {
    return new ApiError(fallback);
  }
  const problem = parseProblemDetails(await readJson(response));
  if (problem === undefined) {
    return new ApiError(fallback);
  }
  return new ApiError({
    status: response.status,
    code: problem.code ?? fallback.code,
    title: problem.title ?? fallback.title,
    detail: problem.detail,
    errors: toFieldErrors(problem.errors),
  });
}

/**
Single entry point for API calls: adds the `Authorization` header and reads Problem Details errors.
*/
/*
Aborts when the caller cancels or after the timeout. Written with `AbortController` and `setTimeout`:
`AbortSignal.any` and `AbortSignal.timeout` are missing from older mobile browsers.
*/
function withTimeout(callerSignal: AbortSignal | undefined): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const abort = (): void => {
    controller.abort();
  };
  const timer = setTimeout(abort, REQUEST_TIMEOUT_MS);
  if (callerSignal?.aborted === true) {
    abort();
  }
  callerSignal?.addEventListener('abort', abort, { once: true });
  return {
    signal: controller.signal,
    clear: (): void => {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', abort);
    },
  };
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  async function request<T>(method: HttpMethod, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const headers = new Headers({ Accept: 'application/json, application/problem+json' });
    const bearer = options.getAccessToken();
    if (bearer !== null) {
      headers.set('Authorization', `Bearer ${bearer}`);
    }
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
      init.body = JSON.stringify(body);
    }

    const timeout = withTimeout(signal);
    init.signal = timeout.signal;
    try {
      let response: Response;
      try {
        response = await fetch(`${options.baseUrl}${path}`, init);
      } catch {
        // No response at all (offline, DNS, CORS, timeout, cancel): same error type, so screens handle one case.
        throw new ApiError({ status: 0, code: NETWORK_ERROR_CODE, title: 'Le serveur est injoignable.' });
      }
      if (!response.ok) {
        throw await toApiError(response);
      }
      return (await readSuccessBody(response)) as T;
    } finally {
      timeout.clear();
    }
  }

  return { request };
}
