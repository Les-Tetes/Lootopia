// Test helper of ProfileForm: the form with buttons that stand for updates of the cached profile.
import { useState } from 'react';

import { aProfile } from './profile-test-data';
import { ProfileForm } from './ProfileForm';

import type { ProfileFormProperties } from './ProfileForm';
import type { JSX } from 'react';

// Each button replaces the cached profile, as a refetch or a saved step would.
const STORED_PROFILES = [
  {
    // A change made elsewhere (another tab or device): geolocation withdrawn.
    label: 'Recharger',
    profile: aProfile({
      consents: {
        geolocation: { granted: false, changedAt: '2026-03-15T10:00:00.000Z' },
        notificationsEmail: { granted: false, changedAt: null },
      },
    }),
  },
  {
    // The cache after the consents step of a save: notification e-mails granted.
    label: 'E-mails enregistrés',
    profile: aProfile({
      consents: {
        geolocation: { granted: true, changedAt: '2026-03-14T10:00:00.000Z' },
        notificationsEmail: { granted: true, changedAt: '2026-03-15T10:00:00.000Z' },
      },
    }),
  },
  {
    // Then notification e-mails withdrawn elsewhere.
    label: 'E-mails retirés ailleurs',
    profile: aProfile({
      consents: {
        geolocation: { granted: true, changedAt: '2026-03-14T10:00:00.000Z' },
        notificationsEmail: { granted: false, changedAt: '2026-03-15T11:00:00.000Z' },
      },
    }),
  },
  {
    // A GET /me sent before the last save, answered after it: the profile as first loaded.
    label: 'Ancien profil',
    profile: aProfile(),
  },
] as const;

/**
The page passes the cached profile: each button replaces it.
*/
export function FormWithRefetch({
  onSubmit,
  onSaved,
}: Readonly<Omit<ProfileFormProperties, 'profile'>>): JSX.Element {
  const [profile, setProfile] = useState(() => aProfile());
  return (
    <>
      {STORED_PROFILES.map(({ label, profile: stored }) => (
        <button
          key={label}
          type="button"
          onClick={() => {
            setProfile(stored);
          }}
        >
          {label}
        </button>
      ))}
      <ProfileForm profile={profile} onSubmit={onSubmit} onSaved={onSaved} />
    </>
  );
}
