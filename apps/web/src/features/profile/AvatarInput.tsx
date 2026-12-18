import { useEffect, useId, useState } from 'react';

import { Label } from '@/components/ui/label';
import { errorMessage } from '@/lib/form-errors';

import { Avatar } from './Avatar';
import { isAcceptableAvatar } from './profile-schema';

import type { Profile } from './profile-api';
import type { AnyFieldApi } from '@tanstack/react-form';
import type { JSX } from 'react';

// Object URL of the image chosen, to show what will be saved; released when another image is chosen
// and when the field leaves the page.
function usePreview(): { previewUrl: string | null; showPreview: (file: File | null) => void } {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(
    () => (): void => {
      if (previewUrl !== null) {
        URL.revokeObjectURL(previewUrl);
      }
    },
    [previewUrl],
  );
  const showPreview = (file: File | null): void => {
    setPreviewUrl(file !== null && isAcceptableAvatar(file) ? URL.createObjectURL(file) : null);
  };
  return { previewUrl, showPreview };
}

/**
Image file of the avatar: the current avatar, or the chosen image as it will be shown (round, cut to a
square at the centre), with the accepted formats and size read with the field.
*/
export function AvatarInput({
  field,
  profile,
}: Readonly<{ field: AnyFieldApi; profile: Profile }>): JSX.Element {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const error = field.state.meta.errors
    .map((item) => errorMessage(item))
    .find((message) => message !== undefined);
  const { previewUrl, showPreview } = usePreview();
  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
      <Avatar nickname={profile.nickname} fileId={profile.avatarFileId} previewUrl={previewUrl} />
      <div className="flex w-full min-w-0 flex-1 flex-col gap-1">
        <Label htmlFor={inputId}>Avatar</Label>
        <input
          id={inputId}
          name="avatar"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? hintId : `${errorId} ${hintId}`}
          className="min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            showPreview(file);
            field.handleChange(file);
          }}
          onBlur={field.handleBlur}
        />
        {error === undefined ? null : (
          <p id={errorId} role="alert" className="text-sm text-refuse">
            {error}
          </p>
        )}
        <p id={hintId} className="text-sm text-muted-foreground">
          JPEG, PNG ou WebP, 5 Mo au plus. L’image est cadrée au centre en carré et réduite à 256
          px.
        </p>
      </div>
    </div>
  );
}
