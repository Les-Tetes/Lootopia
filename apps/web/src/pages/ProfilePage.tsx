import { Link, useSearch } from '@tanstack/react-router';

import { ProtectedImage } from '@/components/ProtectedImage';
import { buttonVariants } from '@/components/ui/button-variants';
import { useProfile } from '@/features/profile/use-profile';
import { usePageTitle } from '@/lib/page-title';

import type { Profile } from '@/features/profile/profile-api';
import type { JSX } from 'react';

const MEMBER_SINCE = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const CROWNS = new Intl.NumberFormat('fr-FR');

function Avatar({ profile }: Readonly<{ profile: Profile }>): JSX.Element {
  const className = 'size-16 shrink-0 rounded-full object-cover';
  if (profile.avatarFileId !== null) {
    return (
      <ProtectedImage
        fileId={profile.avatarFileId}
        alt={`Avatar de ${profile.nickname}`}
        className={className}
      />
    );
  }
  // Without avatar, the first letters of the nickname (mockup J10).
  return (
    <span
      aria-hidden="true"
      className={`${className} flex items-center justify-center bg-primary text-xl font-bold text-primary-foreground`}
    >
      {profile.nickname.slice(0, 2).toUpperCase()}
    </span>
  );
}

function ProfileSummary({
  profile,
  isSaved,
}: Readonly<{ profile: Profile; isSaved: boolean }>): JSX.Element {
  return (
    <>
      {isSaved ? (
        <p role="status" className="mb-4 rounded-md border border-accept p-3 text-sm">
          Votre profil a été enregistré.
        </p>
      ) : null}
      <div className="flex items-center gap-4">
        <Avatar profile={profile} />
        <div>
          <h1 className="text-2xl font-bold break-all">{profile.nickname}</h1>
          <p className="text-sm text-muted-foreground">
            Membre depuis {MEMBER_SINCE.format(new Date(profile.createdAt))}
          </p>
        </div>
      </div>
      <dl className="mt-6 rounded-lg border border-border p-4 text-center">
        <dt className="text-sm text-muted-foreground">Couronnes</dt>
        <dd className="text-2xl font-bold">{CROWNS.format(profile.crownBalance)}</dd>
      </dl>
      <Link to="/profile/edit" className={`${buttonVariants({ variant: 'action' })} mt-6 w-full`}>
        Modifier mon profil
      </Link>
    </>
  );
}

/**
« Profil » (CU6.1, mockup J10): avatar, nickname, crowns and « Modifier mon profil ». The badges and
statistics of the mockup come with their own tickets.
*/
export function ProfilePage(): JSX.Element {
  usePageTitle('Profil');
  // `?saved=true` after « Enregistrer » (CU6.1, step 6).
  const isSaved = useSearch({ strict: false }).saved === true;
  const { data: profile, isError } = useProfile();
  if (isError) {
    return (
      <>
        <h1 className="text-2xl font-bold">Profil</h1>
        <p role="alert" className="mt-4 text-refuse">
          Votre profil n’a pas pu être chargé. Réessayez plus tard.
        </p>
      </>
    );
  }
  if (profile === undefined) {
    return (
      <p role="status" className="text-muted-foreground">
        Chargement du profil…
      </p>
    );
  }
  return <ProfileSummary profile={profile} isSaved={isSaved} />;
}
