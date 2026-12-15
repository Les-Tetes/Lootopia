import { ApiError, problemDetailsSchema } from './api-error';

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
  request: <T>(method: HttpMethod, path: string, body?: unknown) => Promise<T>;
}

const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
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
  const parsed = problemDetailsSchema.safeParse(await readJson(response));
  if (!parsed.success) {
    return new ApiError(fallback);
  }
  const problem = parsed.data;
  return new ApiError({
    status: problem.status ?? fallback.status,
    code: problem.code ?? fallback.code,
    title: problem.title ?? fallback.title,
    detail: problem.detail,
    errors: problem.errors,
  });
}

/**
Single entry point for API calls: adds the `Authorization` header and reads Problem Details errors.
*/
export function createApiClient(options: ApiClientOptions): ApiClient {
  async function request<T>(method: HttpMethod, path: string, body?: unknown): Promise<T> {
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

    let response: Response;
    try {
      response = await fetch(`${options.baseUrl}${path}`, init);
    } catch {
      // No response at all (offline, DNS, CORS): same error type, so screens handle one case.
      throw new ApiError({ status: 0, code: NETWORK_ERROR_CODE, title: 'Le serveur est injoignable.' });
    }
    if (!response.ok) {
      throw await toApiError(response);
    }
    return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
  }

  return { request };
}
