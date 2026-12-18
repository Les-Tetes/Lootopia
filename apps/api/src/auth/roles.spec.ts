import { describe, expect, it } from '@jest/globals';

import { hasMinimumRole, isRole, Role } from './roles';

describe('hasMinimumRole', () => {
  it('hasMinimumRole_sameRole_returnsTrue', () => {
    expect(hasMinimumRole(Role.Organizer, Role.Organizer)).toBe(true);
  });

  it('hasMinimumRole_higherRole_returnsTrue', () => {
    expect(hasMinimumRole(Role.Administrator, Role.Organizer)).toBe(true);
    expect(hasMinimumRole(Role.Administrator, Role.Player)).toBe(true);
  });

  it('hasMinimumRole_lowerRole_returnsFalse', () => {
    expect(hasMinimumRole(Role.Player, Role.Organizer)).toBe(false);
    expect(hasMinimumRole(Role.Organizer, Role.Administrator)).toBe(false);
  });
});

describe('isRole', () => {
  it('isRole_knownIntegers_returnsTrue', () => {
    expect([0, 1, 2].every((value) => isRole(value))).toBe(true);
  });

  it('isRole_otherValues_returnsFalse', () => {
    expect([3, -1, 1.5, '1', null, undefined, ['JOUEUR']].some((value) => isRole(value))).toBe(
      false,
    );
  });
});
