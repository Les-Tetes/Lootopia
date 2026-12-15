import { ApiError } from './api-error';

/**
Errors returned to TanStack Form by an `onSubmitAsync` validator.
*/
export interface FormSubmitErrors {
  form?: string;
  fields: Record<string, string>;
}

/**
Turns an error thrown by the API client into form errors: the `errors` list goes under the fields,
the problem `detail` (or `title`) above the form. Any other error is rethrown.
*/
export function toFormSubmitErrors(error: unknown): FormSubmitErrors {
  if (!(error instanceof ApiError)) {
    throw error;
  }
  const fields: Record<string, string> = {};
  for (const fieldError of error.errors) {
    fields[fieldError.field] = fieldError.message;
  }
  return { form: error.detail ?? error.message, fields };
}

/**
Reads the message of a field error, whether it comes from Zod (an issue) or from the API (a string).
*/
export function errorMessage(error: unknown): string | undefined {
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return undefined;
}
