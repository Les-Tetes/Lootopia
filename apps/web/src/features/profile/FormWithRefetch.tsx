// Test helper of ProfileForm: the form with a button that stands for a background refetch of the profile.
import { useState } from 'react';

import { aProfile } from './profile-test-data';
import { ProfileForm } from './ProfileForm';

import type { ProfileFormProperties } from './ProfileForm';
import type { JSX } from 'react';

// The profile as refetched after a change made elsewhere (another tab or device): geolocation withdrawn.
const WITHDRAWN_ELSEWHERE = aProfile({
  consents: {
    geolocation: { granted: false, changedAt: '2026-03-15T10:00:00.000Z' },
    notificationsEmail: { granted: false, changedAt: null },
  },
});

/**
The page passes the cached profile: « Recharger » replaces it as a refetch would.
*/
export function FormWithRefetch({
  onSubmit,
  onSaved,
}: Readonly<Omit<ProfileFormProperties, 'profile'>>): JSX.Element {
  const [profile, setProfile] = useState(() => aProfile());
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setProfile(WITHDRAWN_ELSEWHERE);
        }}
      >
        Recharger
      </button>
      <ProfileForm profile={profile} onSubmit={onSubmit} onSaved={onSaved} />
    </>
  );
}
