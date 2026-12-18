// Roles of an account (UTILISATEUR.role, cahier § 4.2, § 7.4). One integer per account, hierarchical:
// an administrator can do everything an organizer can, an organizer everything a player can.
export const Role = {
  Player: 0,
  Organizer: 1,
  Administrator: 2,
} as const;

export type Role = (typeof Role)[keyof typeof Role];

const ROLE_VALUES = new Set<number>([Role.Player, Role.Organizer, Role.Administrator]);

export function isRole(value: unknown): value is Role {
  return typeof value === 'number' && ROLE_VALUES.has(value);
}

// True when the caller's role is at least the minimum the route asks for.
export function hasMinimumRole(callerRole: Role, minimumRole: Role): boolean {
  return callerRole >= minimumRole;
}
