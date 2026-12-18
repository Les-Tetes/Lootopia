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
