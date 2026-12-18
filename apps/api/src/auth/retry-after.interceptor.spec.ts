import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';

import { LoginBlockedException } from './login-throttle';
import {
  AUTH_BUSY_CODE,
  AUTH_BUSY_RETRY_AFTER_SECONDS,
  RetryAfterInterceptor,
} from './retry-after.interceptor';

import type { CallHandler, ExecutionContext } from '@nestjs/common';

function run(error: Error): { setHeader: jest.Mock; outcome: Promise<unknown> } {
  const setHeader = jest.fn();
  const context = {
    switchToHttp: (): unknown => ({ getResponse: (): unknown => ({ setHeader }) }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => throwError(() => error) };
  return {
    setHeader,
    outcome: lastValueFrom(new RetryAfterInterceptor().intercept(context, next)),
  };
}

describe('RetryAfterInterceptor', () => {
  it('adds Retry-After to the 503 AUTH_BUSY and passes the error on', async () => {
    const error = new ServiceUnavailableException({ code: AUTH_BUSY_CODE });
    const { setHeader, outcome } = run(error);

    await expect(outcome).rejects.toBe(error);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', String(AUTH_BUSY_RETRY_AFTER_SECONDS));
  });

  it('adds the remaining time as Retry-After to the 429 LOGIN_BLOCKED', async () => {
    const error = new LoginBlockedException(540);
    const { setHeader, outcome } = run(error);

    await expect(outcome).rejects.toBe(error);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '540');
  });

  it('leaves other errors without header', async () => {
    const { setHeader, outcome } = run(new BadRequestException());

    await expect(outcome).rejects.toBeInstanceOf(BadRequestException);
    expect(setHeader).not.toHaveBeenCalled();
  });

  it('leaves a successful answer untouched', async () => {
    const context = {
      switchToHttp: (): unknown => ({ getResponse: (): unknown => ({}) }),
    } as ExecutionContext;
    const next: CallHandler = { handle: () => of('ok') };

    await expect(lastValueFrom(new RetryAfterInterceptor().intercept(context, next))).resolves.toBe(
      'ok',
    );
  });
});
