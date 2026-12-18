/**
Role of an account (cahier § 4.2), as the access token and `user.role` carry it: one integer, hierarchical. An
administrator can do everything an organizer can, an organizer everything a player can.
*/
export const Role = {
  Player: 0,
  Organizer: 1,
  Administrator: 2,
} as const;

export type RoleValue = (typeof Role)[keyof typeof Role];

// True when `role` is at least `minimum` (a route or a menu entry open from that role up).
export function hasRole(role: number, minimum: RoleValue): boolean {
  return role >= minimum;
}

/**
Space a user was sent back from (`?denied=` on their home): the notice names it, no silent jump.
*/
export type DeniedSpace = 'admin' | 'organizer';

export function parseDeniedSpace(value: unknown): DeniedSpace | undefined {
  return value === 'admin' || value === 'organizer' ? value : undefined;
}
