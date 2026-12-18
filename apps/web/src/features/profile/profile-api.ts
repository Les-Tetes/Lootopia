import { getSessionUser } from '@/features/auth/auth-session';
import { api } from '@/lib/api';

import type { QueryClient } from '@tanstack/react-query';

/**
A choice of the user, with the date of its last change (null when the user never chose: not granted).
*/
export interface Consent {
  granted: boolean;
  changedAt: string | null;
}

/**
Profile of the signed-in user, as `GET /me` returns it (CU6.1).
*/
export interface Profile {
  id: string;
  email: string;
  nickname: string;
  avatarFileId: string | null;
  crownBalance: number;
  createdAt: string;
  consents: { geolocation: Consent; notificationsEmail: Consent };
}

/**
The changes of the form; an absent field is not sent.
*/
export interface ProfileChanges {
  nickname?: string;
  avatar?: File;
  geolocation?: boolean;
  notificationsEmail?: boolean;
}

/**
Cache key of the profile: it names the signed-in user, so that another user signing in on the same tab
never sees the previous profile.
*/
export function profileQueryKey(): readonly ['me', string | null] {
  return ['me', getSessionUser()?.id ?? null];
}

export async function fetchProfile(signal?: AbortSignal): Promise<Profile> {
  return await api.request<Profile>('GET', '/me', undefined, signal);
}

/**
A part of the profile saved by « Enregistrer ».
*/
export type SavedPart = 'nickname' | 'avatar' | 'preferences';

/**
A request failed after others were saved: `saved` tells which parts are stored, `reason` is the failure.
*/
export class PartialSaveError extends Error {
  public readonly saved: readonly SavedPart[];
  public readonly reason: unknown;

  public constructor(reason: unknown, saved: readonly SavedPart[]) {
    super('Some changes were saved before a request failed');
    this.name = 'PartialSaveError';
    this.reason = reason;
    this.saved = saved;
  }
}

/**
Saves the changes, the consents first: a withdrawal is recorded even when the nickname or the image is refused
(withdrawing must be as easy as consenting, RGPD art. 7(3)). Then the nickname, then the avatar.
`onStepSaved` receives the profile as stored after each request; when a later request fails, the error
tells which parts were saved (`PartialSaveError`). Returns the profile as saved.
*/
export async function saveProfile(
  changes: ProfileChanges,
  onStepSaved?: (profile: Profile) => void,
): Promise<Profile | undefined> {
  let saved: Profile | undefined;
  const savedParts: SavedPart[] = [];
  const save = async (part: SavedPart, request: () => Promise<Profile>): Promise<void> => {
    try {
      saved = await request();
    } catch (error: unknown) {
      throw savedParts.length === 0 ? error : new PartialSaveError(error, savedParts);
    }
    savedParts.push(part);
    onStepSaved?.(saved);
  };
  if (changes.geolocation !== undefined || changes.notificationsEmail !== undefined) {
    const consents = {
      geolocation: changes.geolocation,
      notificationsEmail: changes.notificationsEmail,
    };
    await save(
      'preferences',
      async () => await api.request<Profile>('PUT', '/me/consents', consents),
    );
  }
  if (changes.nickname !== undefined) {
    const nickname = changes.nickname;
    await save('nickname', async () => await api.request<Profile>('PATCH', '/me', { nickname }));
  }
  if (changes.avatar !== undefined) {
    const form = new FormData();
    form.append('file', changes.avatar);
    await save('avatar', async () => await api.request<Profile>('PUT', '/me/avatar', form));
  }
  return saved;
}

/**
Saves the changes and keeps the cached profile in step after each request: when a later request fails
(nickname saved, image refused), the form compares the inputs with what is really stored. A GET /me in
flight is cancelled first: answered after the save, it would put back the profile as it was before.
*/
export async function saveProfileAndCache(
  queryClient: QueryClient,
  changes: ProfileChanges,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: profileQueryKey() });
  await saveProfile(changes, (profile) => {
    queryClient.setQueryData(profileQueryKey(), profile);
  });
}
