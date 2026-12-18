import { describe, expect, it } from '@jest/globals';

import { unmetCriteria } from './password-criteria';

function ids(password: string): string[] {
  return unmetCriteria(password).map((criterion) => criterion.id);
}

describe('unmetCriteria (RG-01)', () => {
  it('unmetCriteria_compliant12Chars_returnsNone', () => {
    expect(ids('Abcdefghij1!')).toEqual([]);
  });

  it('unmetCriteria_11Chars_returnsLength', () => {
    expect(ids('Abcdefghi1!')).toEqual(['length']);
  });

  it('unmetCriteria_noUppercase_returnsUppercase', () => {
    expect(ids('abcdefghij1!')).toEqual(['uppercase']);
  });

  it('unmetCriteria_noDigit_returnsDigit', () => {
    expect(ids('Abcdefghijk!')).toEqual(['digit']);
  });

  it('unmetCriteria_noSpecial_returnsSpecial', () => {
    expect(ids('Abcdefghijk1')).toEqual(['special']);
  });
});
