// Password policy (RG-01): 12 characters at least, with an uppercase letter, a digit and a special character.
import { ValidateBy } from 'class-validator';

import type { ValidationOptions } from 'class-validator';

export const MIN_PASSWORD_LENGTH = 12;
// Argon2 hashes the whole password: a cap keeps one request from costing too much.
export const MAX_PASSWORD_LENGTH = 128;

export type PasswordCriterion = 'length' | 'uppercase' | 'digit' | 'special';

// MIN_PASSWORD_LENGTH characters at least.
const LENGTH_PATTERN = /^.{12,}$/su;

// Unicode classes: an accented capital (É) is an uppercase letter, any non letter or digit is special.
const CRITERIA: readonly (readonly [PasswordCriterion, (password: string) => boolean])[] = [
  // Counted in code points (`u` flag): an emoji or a letter outside the BMP is one character.
  ['length', (password): boolean => LENGTH_PATTERN.test(password)],
  ['uppercase', (password): boolean => /\p{Lu}/u.test(password)],
  ['digit', (password): boolean => /\p{Nd}/u.test(password)],
  ['special', (password): boolean => /[^\p{L}\p{N}]/u.test(password)],
];

const CRITERION_MESSAGES = new Map<PasswordCriterion, string>([
  ['length', `at least ${String(MIN_PASSWORD_LENGTH)} characters`],
  ['uppercase', 'an uppercase letter'],
  ['digit', 'a digit'],
  ['special', 'a special character'],
]);

// The criteria the password does not meet, in a stable order; empty when it complies.
export function missingPasswordCriteria(password: string): PasswordCriterion[] {
  return CRITERIA.filter(([, isMet]) => !isMet(password)).map(([criterion]) => criterion);
}

// For example "The password must contain an uppercase letter, a digit." (CU1.1: missing criteria listed).
export function describeMissingCriteria(criteria: readonly PasswordCriterion[]): string {
  return `The password must contain ${criteria.map((criterion) => CRITERION_MESSAGES.get(criterion)).join(', ')}.`;
}

// class-validator decorator of the DTOs: one message that lists every missing criterion.
export function IsCompliantPassword(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isCompliantPassword',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && missingPasswordCriteria(value).length === 0,
        defaultMessage: (arguments_) =>
          typeof arguments_?.value === 'string'
            ? describeMissingCriteria(missingPasswordCriteria(arguments_.value))
            : 'The password must be a string.',
      },
    },
    options,
  );
}
