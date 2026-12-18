import { ProtectedImage } from '@/components/ProtectedImage';

import type { JSX } from 'react';

export interface AvatarProperties {
  nickname: string;
  /**
  Stored file of the avatar; without it, the first letters of the nickname (mockup J10).
  */
  fileId: string | null;
  /**
  Object URL of an image just chosen, shown instead of the stored avatar (it is not saved yet).
  */
  previewUrl?: string | null;
}

const SHAPE =
  'size-18 shrink-0 rounded-full object-cover ring-2 ring-offset-2 ring-offset-background';

function Initials({ nickname }: Readonly<{ nickname: string }>): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`${SHAPE} flex items-center justify-center bg-primary text-2xl font-bold text-primary-foreground ring-foreground`}
    >
      {nickname.slice(0, 2).toUpperCase()}
    </span>
  );
}

/**
Round avatar of a player: the image just chosen, the stored image, or the initials of the nickname
(also when the stored image cannot be loaded).
*/
export function Avatar({
  nickname,
  fileId,
  previewUrl = null,
}: Readonly<AvatarProperties>): JSX.Element {
  if (previewUrl !== null) {
    return (
      <img src={previewUrl} alt="Aperçu du nouvel avatar" className={`${SHAPE} ring-foreground`} />
    );
  }
  if (fileId !== null) {
    return (
      <ProtectedImage
        fileId={fileId}
        alt={`Avatar de ${nickname}`}
        className={`${SHAPE} ring-foreground`}
        fallback={<Initials nickname={nickname} />}
      />
    );
  }
  return <Initials nickname={nickname} />;
}
