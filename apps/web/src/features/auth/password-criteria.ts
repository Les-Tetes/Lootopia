/**
Password criteria of RG-01, checked as the user types; the API checks them again.
*/
export interface PasswordCriterion {
  id: 'length' | 'uppercase' | 'digit' | 'special';
  label: string;
  isMet: (password: string) => boolean;
}

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_CRITERIA: readonly PasswordCriterion[] = [
  {
    id: 'length',
    label: `${String(PASSWORD_MIN_LENGTH)} caractères au minimum`,
    // Code points (`u` flag), as the API counts them.
    isMet: (password): boolean => /^.{12,}$/su.test(password),
  },
  {
    id: 'uppercase',
    label: 'une majuscule',
    isMet: (password): boolean => /\p{Lu}/u.test(password),
  },
  { id: 'digit', label: 'un chiffre', isMet: (password): boolean => /\p{Nd}/u.test(password) },
  {
    id: 'special',
    label: 'un caractère spécial',
    isMet: (password): boolean => /[^\p{L}\p{N}]/u.test(password),
  },
];

export function unmetCriteria(password: string): PasswordCriterion[] {
  return PASSWORD_CRITERIA.filter((criterion) => !criterion.isMet(password));
}
