import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';

import { saveConsentAndCache, saveProfileAndCache } from '@/features/profile/profile-api';
import { ProfileForm } from '@/features/profile/ProfileForm';
import { useProfile } from '@/features/profile/use-profile';
import { usePageTitle } from '@/lib/page-title';

import type { ConsentName, ProfileChanges } from '@/features/profile/profile-api';
import type { JSX } from 'react';

/**
« Modifier mon profil » (CU6.1): once saved, the updated profile with a confirmation.
*/
export function ProfileEditPage(): JSX.Element {
  usePageTitle('Modifier mon profil');
  const { data: profile, isError } = useProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const onSubmit = async (changes: ProfileChanges): Promise<void> => {
    await saveProfileAndCache(queryClient, changes);
  };
  const onConsentChange = async (name: ConsentName, isGranted: boolean): Promise<void> => {
    await saveConsentAndCache(queryClient, name, isGranted);
  };
  const onSaved = (wasChanged: boolean): void => {
    // Saved: nothing left to lose, the unsaved-changes confirmation is skipped. Nothing saved, nothing confirmed.
    void navigate({
      to: '/profile',
      search: wasChanged ? { saved: true } : {},
      ignoreBlocker: true,
    });
  };
  return (
    <>
      <Link to="/profile" className="text-sm font-semibold text-foreground underline">
        ← Profil
      </Link>
      <h1 className="mt-2 mb-4 text-2xl font-bold">Modifier mon profil</h1>
      {isError ? (
        <p role="alert" className="text-refuse">
          Votre profil n’a pas pu être chargé. Réessayez plus tard.
        </p>
      ) : null}
      {profile === undefined && !isError ? (
        <p role="status" className="text-muted-foreground">
          Chargement du profil…
        </p>
      ) : null}
      {profile === undefined ? null : (
        <ProfileForm
          profile={profile}
          onSubmit={onSubmit}
          onSaved={onSaved}
          onConsentChange={onConsentChange}
        />
      )}
    </>
  );
}
