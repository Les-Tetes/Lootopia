import type { Profile } from './profile-api';

/**
A profile as `GET /me` returns it, for the web tests.
*/
export function aProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00',
    email: 'joueur@example.test',
    nickname: 'Explorateur',
    avatarFileId: null,
    crownBalance: 1250,
    createdAt: '2026-03-14T10:00:00.000Z',
    consents: {
      geolocation: { granted: true, changedAt: '2026-03-14T10:00:00.000Z' },
      notificationsEmail: { granted: false, changedAt: null },
    },
    ...overrides,
  };
}
