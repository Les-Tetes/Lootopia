import { describe, expect, it } from '@jest/globals';
import { ForbiddenException, InternalServerErrorException } from '@nestjs/common';

import { toProblemDetails } from './problem-details.filter';

describe('toProblemDetails: extension members (RFC 9457)', () => {
  it('toProblemDetails_flatExtensions_addsThemToTheProblem', () => {
    const exception = new ForbiddenException({
      code: 'ACCOUNT_BANNED',
      detail: 'The account is banned.',
      extensions: { reason: 'Cheating', count: 2, final: true, endsAt: null },
    });

    expect(toProblemDetails(exception, '/api/v1/auth/login')).toEqual({
      type: 'about:blank',
      title: 'Forbidden',
      status: 403,
      detail: 'The account is banned.',
      instance: '/api/v1/auth/login',
      code: 'ACCOUNT_BANNED',
      reason: 'Cheating',
      count: 2,
      final: true,
      endsAt: null,
    });
  });

  it('toProblemDetails_extensionNamedAsStandardMemberOrNested_dropsIt', () => {
    const exception = new ForbiddenException({
      extensions: { status: 200, detail: 'hidden', nested: { a: 1 }, list: [1] },
    });

    const problem = toProblemDetails(exception, '/x');

    expect(problem.status).toBe(403);
    expect(problem.detail).toBe('Forbidden');
    expect(problem).not.toHaveProperty('nested');
    expect(problem).not.toHaveProperty('list');
  });

  it('toProblemDetails_serverErrorWithExtensions_dropsThem', () => {
    const exception = new InternalServerErrorException({ extensions: { query: 'SELECT secret' } });

    expect(toProblemDetails(exception, '/x')).not.toHaveProperty('query');
  });
});
