/**
Field error sent by the API in the `errors` list of a validation problem (cahier § 8.6).
*/
export interface ApiFieldError {
  field: string;
  message: string;
}

/**
RFC 9457 Problem Details, plus the application `code` and the `errors` list (cahier § 8.6).
*/
export interface ProblemDetails {
  title: string | undefined;
  detail: string | undefined;
  code: string | undefined;
  errors: readonly unknown[] | undefined;
  /**
  Extension members of the problem (RFC 9457), for example `reason` of a refused login.
  */
  extensions: Readonly<Record<string, unknown>>;
}

const STANDARD_MEMBERS = new Set([
  'type',
  'title',
  'status',
  'detail',
  'instance',
  'code',
  'errors',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/*
Hand-written instead of Zod: this file is in the entry chunk of every screen (the query client needs ApiError),
while Zod is only needed by the forms.
Lenient on purpose: a malformed member is dropped, the valid ones are kept.
The real HTTP status comes from the response, not from the body.
*/
export function parseProblemDetails(body: unknown): ProblemDetails | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const { title, detail, code, errors } = body;
  const extensions = Object.fromEntries(
    Object.entries(body).filter(([name]) => !STANDARD_MEMBERS.has(name)),
  );
  return {
    extensions,
    title: asString(title),
    detail: asString(detail),
    code: asString(code),
    errors: Array.isArray(errors) ? (errors as unknown[]) : undefined,
  };
}

/**
Keeps the items of the `errors` list that have the expected `{ field, message }` shape.
*/
export function toFieldErrors(items: readonly unknown[] | undefined): ApiFieldError[] {
  const fieldErrors: ApiFieldError[] = [];
  const candidates = items ?? [];
  for (const item of candidates) {
    if (!isRecord(item)) {
      continue;
    }

    const { field, message } = item;
    if (typeof field === 'string' && typeof message === 'string') {
      fieldErrors.push({ field, message });
    }
  }
  return fieldErrors;
}

/**
Error thrown by the API client for any non-2xx response.
*/
export class ApiError extends Error {
  public readonly status: number;
  /**
  Stable application code, for example `HUNT_LOCKED`; `UNKNOWN_ERROR` when the API sent none.
  */
  public readonly code: string;
  public readonly detail: string | undefined;
  public readonly errors: readonly ApiFieldError[];
  public readonly extensions: Readonly<Record<string, unknown>>;

  public constructor(parameters: {
    status: number;
    code: string;
    title: string;
    detail?: string | undefined;
    errors?: readonly ApiFieldError[] | undefined;
    extensions?: Readonly<Record<string, unknown>> | undefined;
  }) {
    super(parameters.title);
    this.name = 'ApiError';
    this.status = parameters.status;
    this.code = parameters.code;
    this.detail = parameters.detail;
    this.errors = parameters.errors ?? [];
    this.extensions = parameters.extensions ?? {};
  }
}
