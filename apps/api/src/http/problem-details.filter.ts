// Global exception filter: every error leaves the API as Problem Details (RFC 9457, cahier § 8.6).
import { STATUS_CODES } from 'node:http';

import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';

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
}

// What a feature module may put in an HttpException body, for example
// `new ConflictException({ code: 'HUNT_LOCKED', detail: 'The hunt is locked.' })`.
interface ProblemOverrides {
  code?: string | undefined;
  detail?: string | undefined;
  errors?: FieldError[] | undefined;
}

const UNEXPECTED_ERROR_DETAIL = 'An unexpected error occurred.';
const STATUS_TITLES = new Map(Object.entries(STATUS_CODES));

// 'Not Found' -> 'NOT_FOUND': a stable code when the exception does not give one.
function toCode(title: string): string {
  return title.toUpperCase().replaceAll(/[^A-Z\d]+/gu, '_');
}

function readOverrides(response: string | object): ProblemOverrides {
  if (typeof response === 'string') {
    return { detail: response };
  }
  const { code, detail, errors, message } = response as Record<string, unknown>;
  // Nest's own exceptions carry their text in `message`.
  const text = typeof message === 'string' ? message : undefined;
  return {
    code: typeof code === 'string' ? code : undefined,
    detail: typeof detail === 'string' ? detail : text,
    errors: Array.isArray(errors) ? (errors as FieldError[]) : undefined,
  };
}

export function toProblemDetails(exception: unknown, instance: string): ProblemDetails {
  const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
  // Only an HttpException is meant for the client: any other error may leak internals.
  const overrides = exception instanceof HttpException ? readOverrides(exception.getResponse()) : {};
  const title = STATUS_TITLES.get(String(status)) ?? 'Error';
  return {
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
    // The path only: the query string may carry personal data.
    const instance = new URL(String(httpAdapter.getRequestUrl(request)), 'http://localhost').pathname;
    const problem = toProblemDetails(exception, instance);
    if (!(exception instanceof HttpException)) {
      // The stack stays in the server logs; the client only gets the generic detail.
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    httpAdapter.setHeader(response, 'Content-Type', PROBLEM_CONTENT_TYPE);
    httpAdapter.reply(response, problem, problem.status);
  }
}
