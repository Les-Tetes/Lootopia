import { ApiError } from '@/lib/api-error';
import { toFormSubmitErrors } from '@/lib/form-errors';

import type { FormSubmitErrors } from '@/lib/form-errors';

export const INVALID_CREDENTIALS_MESSAGE = 'Identifiants invalides.';
export const REGISTRATION_REFUSED_MESSAGE =
  'Impossible de créer un compte avec cette adresse e-mail. Si vous avez déjà un compte, connectez-vous.';
export const NICKNAME_TAKEN_MESSAGE = 'Ce pseudo est déjà utilisé.';
export const AUTH_BUSY_MESSAGE = 'Trop de connexions en cours. Réessayez dans quelques secondes.';
export const LOGIN_BLOCKED_MESSAGE =
  'Trop de tentatives de connexion. Attendez 15 minutes avant de réessayer.';

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

// « Votre compte est suspendu jusqu'au 24 décembre 2026 à 11:00. Motif : Spam. » (CU1.2, RG-13)
function sanctionMessage(error: ApiError): string {
  const reason = text(error.extensions['reason']);
  const reasonPart = reason === undefined ? '' : ` Motif : ${reason}.`;
  if (error.code === 'ACCOUNT_BANNED') {
    return `Votre compte est banni.${reasonPart}`;
  }
  const endsAt = text(error.extensions['suspensionEndsAt']);
  const untilPart = endsAt === undefined ? '' : ` jusqu’au ${DATE_FORMAT.format(new Date(endsAt))}`;
  return `Votre compte est suspendu${untilPart}.${reasonPart}`;
}

/**
French messages of the authentication errors; the others go through the shared mapping.
*/
export function toAuthSubmitErrors(
  error: unknown,
  knownFields: readonly string[],
): FormSubmitErrors {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'INVALID_CREDENTIALS': {
        return { form: INVALID_CREDENTIALS_MESSAGE, fields: {} };
      }
      case 'ACCOUNT_SUSPENDED':
      case 'ACCOUNT_BANNED': {
        return { form: sanctionMessage(error), fields: {} };
      }
      case 'REGISTRATION_REFUSED': {
        return { form: REGISTRATION_REFUSED_MESSAGE, fields: {} };
      }
      case 'AUTH_BUSY': {
        return { form: AUTH_BUSY_MESSAGE, fields: {} };
      }
      case 'LOGIN_BLOCKED': {
        return { form: LOGIN_BLOCKED_MESSAGE, fields: {} };
      }
      case 'NICKNAME_TAKEN': {
        return { fields: { nickname: NICKNAME_TAKEN_MESSAGE } };
      }
      default: {
        break;
      }
    }
  }
  return toFormSubmitErrors(error, knownFields);
}
