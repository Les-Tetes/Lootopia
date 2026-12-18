import { describe, expect, it } from '@jest/globals';

import { ApiError } from '@/lib/api-error';
import { RATE_LIMIT_MESSAGE } from '@/lib/form-errors';

import {
  AUTH_BUSY_MESSAGE,
  INVALID_CREDENTIALS_MESSAGE,
  LOGIN_BLOCKED_MESSAGE,
  NICKNAME_TAKEN_MESSAGE,
  REGISTRATION_REFUSED_MESSAGE,
  toAuthSubmitErrors,
} from './auth-errors';

function apiError(code: string, extensions: Record<string, unknown> = {}): ApiError {
  return new ApiError({ status: 403, code, title: 'Error', detail: 'English detail', extensions });
}

describe('toAuthSubmitErrors', () => {
  it('toAuthSubmitErrors_invalidCredentials_returnsFrenchMessage', () => {
    expect(toAuthSubmitErrors(apiError('INVALID_CREDENTIALS'), [])).toEqual({
      form: INVALID_CREDENTIALS_MESSAGE,
      fields: {},
    });
  });

  it('toAuthSubmitErrors_suspended_returnsEndDateAndReason', () => {
    const error = apiError('ACCOUNT_SUSPENDED', {
      reason: 'Spam',
      suspensionEndsAt: '2026-12-24T10:00:00.000Z',
    });

    const { form } = toAuthSubmitErrors(error, []);

    expect(form).toMatch(
      /^Votre compte est suspendu jusqu’au 24 décembre 2026 .+\. Motif : Spam\.$/u,
    );
  });

  it('toAuthSubmitErrors_bannedWithoutReason_returnsBannedMessage', () => {
    expect(toAuthSubmitErrors(apiError('ACCOUNT_BANNED'), []).form).toBe('Votre compte est banni.');
  });

  it('toAuthSubmitErrors_registrationRefused_invitesToLogIn', () => {
    expect(toAuthSubmitErrors(apiError('REGISTRATION_REFUSED'), []).form).toBe(
      REGISTRATION_REFUSED_MESSAGE,
    );
  });

  it('toAuthSubmitErrors_nicknameTaken_returnsNicknameFieldError', () => {
    expect(toAuthSubmitErrors(apiError('NICKNAME_TAKEN'), ['nickname'])).toEqual({
      fields: { nickname: NICKNAME_TAKEN_MESSAGE },
    });
  });

  it('toAuthSubmitErrors_authBusy_asksToRetryShortly', () => {
    const error = new ApiError({ status: 503, code: 'AUTH_BUSY', title: 'Service Unavailable' });

    expect(toAuthSubmitErrors(error, [])).toEqual({ form: AUTH_BUSY_MESSAGE, fields: {} });
  });

  it('toAuthSubmitErrors_loginBlocked_asksToWait', () => {
    const error = new ApiError({ status: 429, code: 'LOGIN_BLOCKED', title: 'Too Many Requests' });

    expect(toAuthSubmitErrors(error, [])).toEqual({ form: LOGIN_BLOCKED_MESSAGE, fields: {} });
  });

  it('toAuthSubmitErrors_rateLimit_returnsFrenchMessage', () => {
    const error = new ApiError({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      title: 'Too Many Requests',
      detail: 'Too many requests, try again later.',
    });

    expect(toAuthSubmitErrors(error, [])).toEqual({ form: RATE_LIMIT_MESSAGE, fields: {} });
  });

  it('toAuthSubmitErrors_otherError_usesSharedMapping', () => {
    expect(toAuthSubmitErrors(apiError('FORBIDDEN'), []).form).toBe('English detail');
  });
});
