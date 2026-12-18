import { describe, expect, it } from '@jest/globals';

import { describeMissingCriteria, missingPasswordCriteria } from './password-policy';

describe('missingPasswordCriteria (RG-01)', () => {
  it('missingPasswordCriteria_compliant12Chars_returnsEmpty', () => {
    expect(missingPasswordCriteria('Abcdefghij1!')).toEqual([]);
  });

  it('missingPasswordCriteria_11Chars_returnsLength', () => {
    expect(missingPasswordCriteria('Abcdefghi1!')).toEqual(['length']);
  });

  it('missingPasswordCriteria_noUppercase_returnsUppercase', () => {
    expect(missingPasswordCriteria('abcdefghij1!')).toEqual(['uppercase']);
  });

  it('missingPasswordCriteria_noDigit_returnsDigit', () => {
    expect(missingPasswordCriteria('Abcdefghijk!')).toEqual(['digit']);
  });

  it('missingPasswordCriteria_noSpecial_returnsSpecial', () => {
    expect(missingPasswordCriteria('Abcdefghijk1')).toEqual(['special']);
  });

  it('missingPasswordCriteria_spaceAsSpecialAndAccentedCapital_returnsEmpty', () => {
    expect(missingPasswordCriteria('Écrire 12 mots')).toEqual([]);
  });

  it('missingPasswordCriteria_empty_returnsAllCriteria', () => {
    expect(missingPasswordCriteria('')).toEqual(['length', 'uppercase', 'digit', 'special']);
  });
});

describe('describeMissingCriteria', () => {
  it('describeMissingCriteria_twoCriteria_listsBoth', () => {
    expect(describeMissingCriteria(['uppercase', 'digit'])).toBe(
      'The password must contain an uppercase letter, a digit.',
    );
  });
});
