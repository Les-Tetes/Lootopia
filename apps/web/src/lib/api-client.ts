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
  A `FormData` body is sent as multipart/form-data (and stops after `BLOB_TIMEOUT_MS`), any other body as JSON.
  */
  request: <T>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ) => Promise<T>;
  /**
  GET of a binary resource (a protected image) with the same header, timeout and errors.
  */
  requestBlob: (path: string, signal?: AbortSignal) => Promise<Blob>;
}

/**
A stalled connection ends in a `NETWORK_ERROR` instead of a loading state that never stops.
*/
export const REQUEST_TIMEOUT_MS = 15_000;
// An image of up to 5 MiB on a slow mobile link needs longer than a JSON answer (5 MiB in 15 s asks
// for 2.8 Mbit/s): the download or upload of a file gets 60 s (about 0.7 Mbit/s).
export const BLOB_TIMEOUT_MS = 60_000;

const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const INVALID_RESPONSE_CODE = 'INVALID_RESPONSE';
const INVALID_ACCESS_TOKEN_CODE = 'INVALID_ACCESS_TOKEN';

/**
Encodes one dynamic part of a path (an id, a slug), so a value such as `../users/42` cannot change the route.
*/
export function pathSegment(value: string): string {
  return encodeURIComponent(value);
}

/*
The token must only reach our own API: the base URL is a same-origin path (`/api/v1`, not `//host` or `https://host`)
and a route cannot climb out of it (`..`, `.` segments) or point to another host (`//`, `\\`).
*/
function isSameOriginPath(value: string): boolean {
  return value.startsWith('/') && !value.startsWith('//') && !value.includes('\\');
}

// Browsers also read `%2e` as a dot in a path segment.
function isDotSegment(segment: string): boolean {
  const decoded = segment.toLowerCase().replaceAll('%2e', '.');
  return decoded === '.' || decoded === '..';
}

function assertSafePath(path: string): void {
  const route = path.split(/[?#]/, 1)[0] ?? '';
  if (!isSameOriginPath(path) || route.split('/').some((segment) => isDotSegment(segment))) {
    throw new TypeError(`Unsafe API path: ${path}`);
  }
}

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
  let text: string;
  try {
    text = await response.text();
  } catch {
    // The body stalled past the timeout, or the caller cancelled while it was read.
    throw new ApiError({
      status: 0,
      code: NETWORK_ERROR_CODE,
      title: 'Le serveur est injoignable.',
    });
  }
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

async function readBlob(response: Response): Promise<Blob> {
  try {
    return await response.blob();
  } catch {
    throw new ApiError({
      status: 0,
      code: NETWORK_ERROR_CODE,
      title: 'Le serveur est injoignable.',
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
    extensions: problem.extensions,
  });
}

/**
Single entry point for API calls: adds the `Authorization` header and reads Problem Details errors.
*/
/*
Aborts when the caller cancels or after the timeout. Written with `AbortController` and `setTimeout`:
`AbortSignal.any` and `AbortSignal.timeout` are missing from older mobile browsers.
*/
function withTimeout(
  callerSignal: AbortSignal | undefined,
  timeoutMs: number,
): {
  signal: AbortSignal;
  clear: () => void;
} {
  const controller = new AbortController();
  const abort = (): void => {
    controller.abort();
  };
  const timer = setTimeout(abort, timeoutMs);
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

const JSON_ACCEPT = 'application/json, application/problem+json';

function buildHeaders(accessToken: string | null, accept: string): Headers {
  const headers = new Headers({ Accept: accept });
  if (accessToken !== null) {
    try {
      headers.set('Authorization', `Bearer ${accessToken}`);
    } catch {
      // A token with a character not allowed in a header (corrupt or truncated value): nothing is sent.
      throw new ApiError({
        status: 0,
        code: INVALID_ACCESS_TOKEN_CODE,
        title: 'La session est invalide.',
      });
    }
  }
  return headers;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  if (!isSameOriginPath(options.baseUrl)) {
    throw new TypeError(`The API base URL must be a same-origin path: ${options.baseUrl}`);
  }

  // One call: safe path, token, timeout, Problem Details errors; `read` reads the body before the timeout ends.
  async function send<T>(
    path: string,
    init: RequestInit,
    signal: AbortSignal | undefined,
    read: (response: Response) => Promise<T>,
    timeoutMs: number = REQUEST_TIMEOUT_MS,
  ): Promise<T> {
    const timeout = withTimeout(signal, timeoutMs);
    try {
      let response: Response;
      try {
        response = await fetch(`${options.baseUrl}${path}`, { ...init, signal: timeout.signal });
      } catch {
        // No response at all (offline, DNS, CORS, timeout, cancel): same error type, so screens handle one case.
        throw new ApiError({
          status: 0,
          code: NETWORK_ERROR_CODE,
          title: 'Le serveur est injoignable.',
        });
      }
      if (!response.ok) {
        throw await toApiError(response);
      }
      return await read(response);
    } finally {
      timeout.clear();
    }
  }

  async function request<T>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    assertSafePath(path);
    const headers = buildHeaders(options.getAccessToken(), JSON_ACCEPT);
    const init: RequestInit = { method, headers };
    // A FormData (a file upload) is sent as multipart/form-data: the browser sets the Content-Type and its boundary.
    // Sending up to 5 MiB on a slow mobile link takes as long as a download: same 60 s budget.
    const isUpload = body instanceof FormData;
    if (isUpload) {
      init.body = body;
    } else if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
      init.body = JSON.stringify(body);
    }
    const timeoutMs = isUpload ? BLOB_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
    return (await send(path, init, signal, readSuccessBody, timeoutMs)) as T;
  }

  async function requestBlob(path: string, signal?: AbortSignal): Promise<Blob> {
    assertSafePath(path);
    const headers = buildHeaders(options.getAccessToken(), `image/*, ${JSON_ACCEPT}`);
    return await send(path, { method: 'GET', headers }, signal, readBlob, BLOB_TIMEOUT_MS);
  }

  return { request, requestBlob };
}
