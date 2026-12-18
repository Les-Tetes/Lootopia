import { describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { DatabaseError } from 'pg';

import {
  PROBLEM_CONTENT_TYPE,
  ProblemDetailsFilter,
  toProblemDetails,
} from './problem-details.filter';

import type { ArgumentsHost } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';

describe('toProblemDetails (body of the exception)', () => {
  it('returns 400 with the field errors for a validation error', () => {
    const exception = new BadRequestException({
      code: 'VALIDATION_FAILED',
      detail: 'The request contains invalid fields.',
      errors: [{ field: 'limit', message: 'limit must not be greater than 100' }],
    });

    expect(toProblemDetails(exception, '/api/v1/hunts')).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'The request contains invalid fields.',
      instance: '/api/v1/hunts',
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'limit', message: 'limit must not be greater than 100' }],
    });
  });

  it('returns 404 with the exception message and a derived code', () => {
    const problem = toProblemDetails(new NotFoundException('Hunt not found'), '/api/v1/hunts/1');

    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'Hunt not found',
      instance: '/api/v1/hunts/1',
      code: 'NOT_FOUND',
    });
  });

  it('keeps the application code given by the exception', () => {
    const exception = new ConflictException({ code: 'HUNT_LOCKED', detail: 'The hunt is locked.' });

    const problem = toProblemDetails(exception, '/api/v1/hunts/1');

    expect(problem).toMatchObject({
      status: 409,
      code: 'HUNT_LOCKED',
      detail: 'The hunt is locked.',
    });
  });
});

describe('toProblemDetails (status codes)', () => {
  it('returns 401 for a missing session', () => {
    expect(toProblemDetails(new UnauthorizedException(), '/x')).toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('returns 403 for an insufficient role', () => {
    expect(toProblemDetails(new ForbiddenException(), '/x')).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });

  it('returns 429 when a limit is reached', () => {
    expect(toProblemDetails(new HttpException('Slow down', 429), '/x')).toMatchObject({
      status: 429,
      title: 'Too Many Requests',
      code: 'TOO_MANY_REQUESTS',
      detail: 'Slow down',
    });
  });

  it('returns a generic 500 without the message or the stack for an unexpected error', () => {
    const problem = toProblemDetails(new Error('connection to db.internal:5432 failed'), '/x');

    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: '/x',
      code: 'INTERNAL_SERVER_ERROR',
    });
  });
});

describe('toProblemDetails (contract)', () => {
  it('joins a list of messages into the detail', () => {
    const exception = new BadRequestException(['name must be a string', 'age must be an integer']);

    expect(toProblemDetails(exception, '/x').detail).toBe(
      'name must be a string; age must be an integer',
    );
  });

  it('ignores body keys outside the contract', () => {
    const exception = new ServiceUnavailableException({
      code: 'DATABASE_UNAVAILABLE',
      internal: 'secret',
    });

    expect(toProblemDetails(exception, '/health')).toEqual({
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
      detail: 'An unexpected error occurred.',
      instance: '/health',
      code: 'DATABASE_UNAVAILABLE',
    });
  });
});

describe('toProblemDetails (no internal text for the client)', () => {
  it('replaces the message of a 5xx exception with the generic detail', () => {
    const exception = new InternalServerErrorException('relation "utilisateur" does not exist');

    expect(toProblemDetails(exception, '/x').detail).toBe('An unexpected error occurred.');
  });

  it('ignores the message key of a 5xx exception body', () => {
    const exception = new ServiceUnavailableException({ message: 'connect ECONNREFUSED db:5432' });

    expect(toProblemDetails(exception, '/x').detail).toBe('An unexpected error occurred.');
  });

  it('keeps the detail a 5xx exception gives on purpose', () => {
    const exception = new ServiceUnavailableException({ detail: 'The database is unreachable.' });

    expect(toProblemDetails(exception, '/x').detail).toBe('The database is unreachable.');
  });

  it('keeps only the field and message strings of the field errors', () => {
    const exception = new BadRequestException({
      errors: [{ field: 'name', message: 'too long', value: 'secret' }, { field: 1 }, 'x'],
    });

    expect(toProblemDetails(exception, '/x').errors).toEqual([
      { field: 'name', message: 'too long' },
    ]);
  });

  it('never quotes the request body of invalid JSON', () => {
    const exception = new BadRequestException('"{"password":"hunter2"" is not valid JSON', {
      cause: new SyntaxError('quoted body'),
    });

    expect(toProblemDetails(exception, '/x').detail).toBe('The request body is not valid JSON.');
  });

  it('never quotes the path of a badly encoded URL', () => {
    const exception = new BadRequestException("Failed to decode param '%FF'", {
      cause: new URIError('URI malformed'),
    });

    expect(toProblemDetails(exception, '/x').detail).toBe('The request path is not valid.');
  });
});

const REQUEST_URL = '/api/v1/hunts?email=a@b.c';

// A unique violation as pg reports it: the detail repeats the value of the row.
function uniqueViolation(): DatabaseError {
  const error = new DatabaseError(
    'duplicate key value violates unique constraint "utilisateur_email_lower_key"',
    0,
    'error',
  );
  error.code = '23505';
  error.detail = 'Key (lower(email::text))=(alice@example.com) already exists.';
  return error;
}

function createHttpAdapter(isStarted: boolean): Record<string, jest.Mock> {
  return {
    getRequestUrl: jest.fn((): string => REQUEST_URL),
    isHeadersSent: jest.fn((): boolean => isStarted),
    setHeader: jest.fn(),
    reply: jest.fn(),
    end: jest.fn(),
  };
}

const host = {
  switchToHttp: (): object => ({ getRequest: (): object => ({}), getResponse: (): object => ({}) }),
} as unknown as ArgumentsHost;

describe('ProblemDetailsFilter.catch', () => {
  it('replies with the problem as application/problem+json and the path without the query', () => {
    const httpAdapter = createHttpAdapter(false);
    const filter = new ProblemDetailsFilter({ httpAdapter } as unknown as HttpAdapterHost);

    filter.catch(new NotFoundException(`Cannot GET ${REQUEST_URL}`), host);

    expect(httpAdapter['setHeader']).toHaveBeenCalledWith({}, 'Content-Type', PROBLEM_CONTENT_TYPE);
    expect(httpAdapter['reply']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        status: 404,
        instance: '/api/v1/hunts',
        detail: 'Cannot GET /api/v1/hunts',
      }),
      404,
    );
  });

  it('logs the stack of an unexpected error', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const filter = new ProblemDetailsFilter({
      httpAdapter: createHttpAdapter(false),
    } as unknown as HttpAdapterHost);

    filter.catch(new Error('disk full'), host);

    expect(error).toHaveBeenCalledWith(expect.stringContaining('Error: disk full'));
    error.mockRestore();
  });

  it('logs a database error by class, code and frames, without its message or detail', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const filter = new ProblemDetailsFilter({
      httpAdapter: createHttpAdapter(false),
    } as unknown as HttpAdapterHost);
    filter.catch(uniqueViolation(), host);

    const logged = String(error.mock.calls[0]?.[0]);
    expect(logged).toMatch(/^DatabaseError 23505\n\s+at /u);
    expect(logged).not.toContain('alice@example.com');
    expect(logged).not.toContain('utilisateur_email_lower_key');
    error.mockRestore();
  });

  it('logs a connection error by class, code and frames, without the host it names', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const filter = new ProblemDetailsFilter({
      httpAdapter: createHttpAdapter(false),
    } as unknown as HttpAdapterHost);
    const refused = Object.assign(new Error('connect ECONNREFUSED db.internal:5432'), {
      code: 'ECONNREFUSED',
    });
    filter.catch(refused, host);

    const logged = String(error.mock.calls[0]?.[0]);
    expect(logged).toMatch(/^Error ECONNREFUSED\n\s+at /u);
    expect(logged).not.toContain('db.internal');
    error.mockRestore();
  });
});

describe('ProblemDetailsFilter.catch (database busy)', () => {
  it('replies 503 DATABASE_BUSY with Retry-After when no connection became free in time', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const httpAdapter = createHttpAdapter(false);
    const filter = new ProblemDetailsFilter({ httpAdapter } as unknown as HttpAdapterHost);

    filter.catch(new Error('timeout exceeded when trying to connect'), host);

    expect(httpAdapter['setHeader']).toHaveBeenCalledWith({}, 'Retry-After', '2');
    expect(httpAdapter['reply']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ status: 503, code: 'DATABASE_BUSY' }),
      503,
    );
    error.mockRestore();
  });

  it('does not add Retry-After to another unexpected error', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const httpAdapter = createHttpAdapter(false);
    const filter = new ProblemDetailsFilter({ httpAdapter } as unknown as HttpAdapterHost);

    filter.catch(new Error('disk full'), host);

    expect(httpAdapter['setHeader']).not.toHaveBeenCalledWith({}, 'Retry-After', expect.anything());
    expect(httpAdapter['reply']).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ status: 500 }),
      500,
    );
    error.mockRestore();
  });

  it('ends a response already started without writing a problem', () => {
    const httpAdapter = createHttpAdapter(true);
    const filter = new ProblemDetailsFilter({ httpAdapter } as unknown as HttpAdapterHost);

    filter.catch(new NotFoundException(), host);

    expect(httpAdapter['end']).toHaveBeenCalledWith({});
    expect(httpAdapter['reply']).not.toHaveBeenCalled();
  });
});
