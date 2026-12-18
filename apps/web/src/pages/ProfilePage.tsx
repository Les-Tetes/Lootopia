import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { buttonVariants } from '@/components/ui/button-variants';
import { Avatar } from '@/features/profile/Avatar';
import { useProfile } from '@/features/profile/use-profile';
import { usePageTitle } from '@/lib/page-title';

import type { Profile } from '@/features/profile/profile-api';
import type { JSX } from 'react';

const MEMBER_SINCE = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const CROWNS = new Intl.NumberFormat('fr-FR');

const SAVED_MESSAGE = 'Votre profil a été enregistré.';
const LOADING_MESSAGE = 'Chargement du profil…';

function ProfileSummary({ profile }: Readonly<{ profile: Profile }>): JSX.Element {
  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar nickname={profile.nickname} fileId={profile.avatarFileId} />
        <div className="min-w-0">
          <h1 className="text-xl leading-tight font-bold break-words">{profile.nickname}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Membre depuis {MEMBER_SINCE.format(new Date(profile.createdAt))}
          </p>
        </div>
      </div>
      <dl className="mt-6 rounded-xl bg-surface p-4 text-center">
        <dt className="text-sm text-muted-foreground">Couronnes</dt>
        <dd className="text-2xl font-bold">{CROWNS.format(profile.crownBalance)}</dd>
      </dl>
      <Link to="/profile/edit" className={`${buttonVariants({ variant: 'action' })} mt-6 w-full`}>
        Modifier mon profil
      </Link>
    </>
  );
}

// Confirmation of a save (`?saved=true`, CU6.1 step 6): the URL parameter is removed once read, so that a
// reload or the back button does not show it again. The message comes after the first render, into a
// live region that already exists: screen readers announce it.
function useWasJustSaved(): boolean {
  const isSavedInUrl = useSearch({ strict: false }).saved === true;
  const navigate = useNavigate();
  const [wasJustSaved, setWasJustSaved] = useState(false);
  useEffect(() => {
    if (!isSavedInUrl) {
      return;
    }
    const timer = setTimeout(() => {
      setWasJustSaved(true);
      void navigate({ to: '/profile', search: {}, replace: true });
    }, 0);
    return (): void => {
      clearTimeout(timer);
    };
  }, [isSavedInUrl, navigate]);
  return wasJustSaved;
}

/**
« Profil » (CU6.1, mockup J10): avatar, nickname, crowns and « Modifier mon profil ». The badges and
statistics of the mockup come with their own tickets.
*/
export function ProfilePage(): JSX.Element {
  usePageTitle('Profil');
  const wasJustSaved = useWasJustSaved();
  const { data: profile, isError } = useProfile();
  const isLoading = profile === undefined && !isError;
  return (
    <>
      <div role="status">
        {isLoading ? <p className="text-muted-foreground">{LOADING_MESSAGE}</p> : null}
        {wasJustSaved ? (
          <p className="mb-4 rounded-md border border-accept bg-surface p-3 text-sm">
            {SAVED_MESSAGE}
          </p>
        ) : null}
      </div>
      {isError ? (
        <>
          <h1 className="text-2xl font-bold">Profil</h1>
          <p role="alert" className="mt-4 text-refuse">
            Votre profil n’a pas pu être chargé. Réessayez plus tard.
          </p>
        </>
      ) : null}
      {profile === undefined ? null : <ProfileSummary profile={profile} />}
    </>
  );
}
