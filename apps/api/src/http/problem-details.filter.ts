// Global exception filter: every error leaves the API as Problem Details (RFC 9457, cahier § 8.6).
import { STATUS_CODES } from 'node:http';

import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseError } from 'pg';

import { describeDatabaseError, isPoolTimeout } from '../database/database-errors';

import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export interface FieldError {
  field: string;
  message: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  errors?: FieldError[];
  // RFC 9457 extension members, for example the reason of a sanction (see readExtensions).
  [extension: string]: unknown;
}

export type ProblemExtensionValue = string | number | boolean | null;

// What a feature module may put in an HttpException body, for example
// `new ConflictException({ code: 'HUNT_LOCKED', detail: 'The hunt is locked.' })`.
// `extensions` adds members to the problem, for example `{ reason: '...' }`.
interface ProblemOverrides {
  code?: string | undefined;
  detail?: string | undefined;
  errors?: FieldError[] | undefined;
  extensions?: Record<string, ProblemExtensionValue> | undefined;
}

// Extension members never replace a standard member of the problem.
const RESERVED_MEMBERS = new Set([
  'type',
  'title',
  'status',
  'detail',
  'instance',
  'code',
  'errors',
]);

export const DATABASE_BUSY_CODE = 'DATABASE_BUSY';
// About the time a saturated connection pool takes to drain.
export const DATABASE_BUSY_RETRY_AFTER_SECONDS = 2;

const UNEXPECTED_ERROR_DETAIL = 'An unexpected error occurred.';
// The messages of these parse errors quote the request (body or path): they never reach the client.
const INVALID_JSON_DETAIL = 'The request body is not valid JSON.';
const INVALID_PATH_DETAIL = 'The request path is not valid.';
const STATUS_TITLES = new Map(Object.entries(STATUS_CODES));

// 'Not Found' -> 'NOT_FOUND': a stable code when the exception does not give one.
function toCode(title: string): string {
  return title.toUpperCase().replaceAll(/[^A-Z\d]+/gu, '_');
}

// Nest's own exceptions carry their text in `message` (a list for its built-in validation).
function readText(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  return Array.isArray(value) ? value.join('; ') : undefined;
}

function isFieldError(value: unknown): value is FieldError {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { field, message } = value as Record<string, unknown>;
  return typeof field === 'string' && typeof message === 'string';
}

// Only `{ field, message }` entries are kept, without any other key.
function readFieldErrors(value: unknown): FieldError[] | undefined {
  return Array.isArray(value)
    ? value.filter(isFieldError).map(({ field, message }) => ({ field, message }))
    : undefined;
}

function isExtensionValue(value: unknown): value is ProblemExtensionValue {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

// Only flat values (text, number, boolean, null) under a name that is not a standard member.
function readExtensions(value: unknown): Record<string, ProblemExtensionValue> | undefined {
  const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);
  return isObject
    ? Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, ProblemExtensionValue] =>
            !RESERVED_MEMBERS.has(entry[0]) && isExtensionValue(entry[1]),
        ),
      )
    : undefined;
}

// A 5xx shows only a `detail` given on purpose: its `message` may wrap an internal error
// (for example `new InternalServerErrorException(error.message)`).
function readOverrides(response: string | object, isServerError: boolean): ProblemOverrides {
  if (typeof response === 'string') {
    return isServerError ? {} : { detail: response };
  }
  const { code, detail, errors, extensions, message } = response as Record<string, unknown>;
  return {
    code: typeof code === 'string' ? code : undefined,
    detail: isServerError ? readText(detail) : (readText(detail) ?? readText(message)),
    errors: readFieldErrors(errors),
    // A 5xx keeps none: like its message, they may come from an internal error.
    extensions: isServerError ? undefined : readExtensions(extensions),
  };
}

function readHttpOverrides(exception: HttpException, status: number): ProblemOverrides {
  if (exception.cause instanceof SyntaxError) {
    return { detail: INVALID_JSON_DETAIL };
  }
  if (exception.cause instanceof URIError) {
    return { detail: INVALID_PATH_DETAIL };
  }
  return readOverrides(exception.getResponse(), status >= 500);
}

// Database messages may repeat the query values (e-mail, hash), and a connection error (a Node
// system error with a code: ECONNREFUSED, ENOTFOUND...) names the host and port: only the error
// class, its code and the stack frames are logged for them.
function describeForLog(exception: unknown): string {
  if (!(exception instanceof Error)) {
    return String(exception);
  }
  const { code } = exception as { code?: unknown };
  return typeof code === 'string' || exception instanceof DatabaseError
    ? describeDatabaseError(exception)
    : (exception.stack ?? exception.message);
}

export function toProblemDetails(exception: unknown, instance: string): ProblemDetails {
  const status =
    exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
  // Only an HttpException is meant for the client: any other error may leak internals.
  const overrides = exception instanceof HttpException ? readHttpOverrides(exception, status) : {};
  const title = STATUS_TITLES.get(String(status)) ?? 'Error';
  return {
    ...overrides.extensions,
    type: 'about:blank',
    title,
    status,
    detail: overrides.detail ?? (status >= 500 ? UNEXPECTED_ERROR_DETAIL : title),
    instance,
    code: overrides.code ?? toCode(title),
    ...(overrides.errors !== undefined && { errors: overrides.errors }),
  };
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  public constructor(private readonly adapterHost: HttpAdapterHost) {}

  public catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const context = host.switchToHttp();
    const request: unknown = context.getRequest();
    const response: unknown = context.getResponse();
    if (!(exception instanceof HttpException)) {
      // The stack stays in the server logs; the client only gets the generic detail.
      this.logger.error(describeForLog(exception));
    }
    // A response already started cannot carry a problem: end it, as Nest's own filter does.
    if (httpAdapter.isHeadersSent(response) === true) {
      httpAdapter.end(response);
      return;
    }
    // No database connection became free in time: a temporary overload (503 and Retry-After), not a bug (500).
    const isDatabaseBusy = isPoolTimeout(exception);
    // The path only: the query string may carry personal data. Nest's "Cannot GET <url>" detail
    // of an unknown route repeats the full URL, so it gets the path too.
    const url = String(httpAdapter.getRequestUrl(request));
    const queryStart = url.indexOf('?');
    const instance = queryStart === -1 ? url : url.slice(0, queryStart);
    const problem = toProblemDetails(
      isDatabaseBusy
        ? new ServiceUnavailableException({
            code: DATABASE_BUSY_CODE,
            detail: 'The service is busy, try again shortly.',
          })
        : exception,
      instance,
    );
    if (queryStart !== -1) {
      problem.detail = problem.detail.replaceAll(url, () => instance);
    }
    httpAdapter.setHeader(response, 'Content-Type', PROBLEM_CONTENT_TYPE);
    if (isDatabaseBusy) {
      httpAdapter.setHeader(response, 'Retry-After', String(DATABASE_BUSY_RETRY_AFTER_SECONDS));
    }
    httpAdapter.reply(response, problem, problem.status);
  }
}
