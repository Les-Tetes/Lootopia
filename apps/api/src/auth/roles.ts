// Role codes of the ROLE table (cahier § 4.2, § 7.4). They are cumulative but given separately: an
// administrator is not an organizer unless the Organizer role was given too (least privilege).
export const Role = {
  Player: 'JOUEUR',
  Organizer: 'ORGANISATEUR',
  Administrator: 'ADMINISTRATEUR',
} as const;

export type RoleCode = (typeof Role)[keyof typeof Role];

// True when the route asks for no role, or when the caller holds at least one of the roles it lists.
export function hasRequiredRole(
  callerRoles: readonly string[],
  requiredRoles: readonly RoleCode[],
): boolean {
  return requiredRoles.length === 0 || requiredRoles.some((role) => callerRoles.includes(role));
}
