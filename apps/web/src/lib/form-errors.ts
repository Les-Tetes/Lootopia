import { ApiError } from './api-error';

export const UNEXPECTED_ERROR_MESSAGE = 'Une erreur inattendue est survenue. Réessayez plus tard.';
export const RATE_LIMIT_MESSAGE =
  'Trop de requêtes en peu de temps. Patientez un moment avant de réessayer.';
export const SERVER_ERROR_MESSAGE = 'Le serveur a rencontré un problème. Réessayez plus tard.';

/**
Errors returned to TanStack Form by an `onSubmitAsync` validator.
*/
export interface FormSubmitErrors {
  form?: string;
  fields: Record<string, string>;
}

/**
Turns an error thrown by the API client into form errors: the `errors` list goes under the fields,
the problem `detail` (or `title`) above the form, with the messages of errors that match no field of the form (`knownFields`). Any other error gives a generic message above the form.
A rate limit (429) gives a French message, whatever the API `detail`.
A server error (5xx) also gives a generic message: its body may come from a proxy or carry internal details.
*/
export function toFormSubmitErrors(
  error: unknown,
  knownFields: readonly string[],
): FormSubmitErrors {
  if (!(error instanceof ApiError)) {
    return { form: UNEXPECTED_ERROR_MESSAGE, fields: {} };
  }
  if (error.status >= 500) {
    return { form: SERVER_ERROR_MESSAGE, fields: {} };
  }
  if (error.status === 429) {
    // The API `detail` of the rate limit is in English and gives no delay we could promise.
    return { form: RATE_LIMIT_MESSAGE, fields: {} };
  }
  const fields: Record<string, string> = {};
  const unmatched: string[] = [];
  for (const fieldError of error.errors) {
    if (knownFields.includes(fieldError.field)) {
      fields[fieldError.field] = fieldError.message;
    } else {
      unmatched.push(fieldError.message);
    }
  }
  return { form: [error.detail ?? error.message, ...unmatched].join(' '), fields };
}

/**
Reads the message of a field error, whether it comes from Zod (an issue) or from the API (a string).
*/
export function errorMessage(error: unknown): string | undefined {
  if (typeof error === 'string') {
    return error;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return undefined;
}
