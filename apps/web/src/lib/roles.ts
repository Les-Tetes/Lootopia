/**
Role codes of the API (cahier § 4.2), as the access token and `user.roles` carry them. Cumulative but given separately:
an administrator only sees the organizer space if the Organizer role was given too.
*/
export const Role = {
  Player: 'JOUEUR',
  Organizer: 'ORGANISATEUR',
  Administrator: 'ADMINISTRATEUR',
} as const;

export type RoleCode = (typeof Role)[keyof typeof Role];

/**
Space a user was sent back from (`?denied=` on their home): the notice names it, no silent jump.
*/
export type DeniedSpace = 'admin' | 'organizer';

export function parseDeniedSpace(value: unknown): DeniedSpace | undefined {
  return value === 'admin' || value === 'organizer' ? value : undefined;
}
