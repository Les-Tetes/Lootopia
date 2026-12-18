/**
@jest-environment node
*/
import { describe, expect, it } from '@jest/globals';

import { ApiError } from './api-error';
import {
  RATE_LIMIT_MESSAGE,
  SERVER_ERROR_MESSAGE,
  toFormSubmitErrors,
  UNEXPECTED_ERROR_MESSAGE,
} from './form-errors';

describe('toFormSubmitErrors', () => {
  it('toFormSubmitErrors_errorOnKnownField_putsMessageUnderField', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Invalid',
      detail: 'Données invalides.',
      errors: [{ field: 'email', message: 'Adresse déjà utilisée.' }],
    });

    expect(toFormSubmitErrors(error, ['email'])).toEqual({
      form: 'Données invalides.',
      fields: { email: 'Adresse déjà utilisée.' },
    });
  });

  it('toFormSubmitErrors_errorOnUnknownField_addsMessageToFormError', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Invalid',
      detail: 'Données invalides.',
      errors: [{ field: 'address.zip', message: 'Code postal invalide.' }],
    });

    expect(toFormSubmitErrors(error, ['email'])).toEqual({
      form: 'Données invalides. Code postal invalide.',
      fields: {},
    });
  });

  it('toFormSubmitErrors_rateLimit_showsFrenchMessageInsteadOfEnglishDetail', () => {
    const error = new ApiError({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      title: 'Too Many Requests',
      detail: 'Too many requests, try again later.',
    });

    expect(toFormSubmitErrors(error, ['email'])).toEqual({
      form: RATE_LIMIT_MESSAGE,
      fields: {},
    });
  });

  it('toFormSubmitErrors_nonApiError_returnsGenericMessage', () => {
    expect(toFormSubmitErrors(new TypeError('boom'), ['email'])).toEqual({
      form: UNEXPECTED_ERROR_MESSAGE,
      fields: {},
    });
  });

  it('toFormSubmitErrors_serverError_showsGenericMessageInsteadOfDetail', () => {
    const error = new ApiError({
      status: 500,
      code: 'UNKNOWN_ERROR',
      title: 'Internal Server Error',
      detail: 'QueryFailedError: relation "users" at /app/dist/main.js',
      errors: [{ field: 'email', message: 'stack trace' }],
    });

    expect(toFormSubmitErrors(error, ['email'])).toEqual({
      form: SERVER_ERROR_MESSAGE,
      fields: {},
    });
  });
});
