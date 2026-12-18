import { describe, expect, it } from '@jest/globals';

import { hasRequiredRole, Role } from './roles';

describe('hasRequiredRole', () => {
  it('hasRequiredRole_noRequiredRoles_returnsTrue', () => {
    expect(hasRequiredRole([Role.Player], [])).toBe(true);
  });

  it('hasRequiredRole_callerHasOneOfTheRoles_returnsTrue', () => {
    expect(
      hasRequiredRole([Role.Player, Role.Organizer], [Role.Administrator, Role.Organizer]),
    ).toBe(true);
  });

  it('hasRequiredRole_callerLacksEveryRole_returnsFalse', () => {
    expect(hasRequiredRole([Role.Player, Role.Administrator], [Role.Organizer])).toBe(false);
  });

  it('hasRequiredRole_emptyCallerRoles_returnsFalse', () => {
    expect(hasRequiredRole([], [Role.Player])).toBe(false);
  });
});
