import { getSessionUser } from '@/features/auth/auth-session';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-error';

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
}

/**
A consent of the profile (RG-05, RG-26); each one is saved on its own, as soon as the user changes it.
*/
export type ConsentName = keyof Profile['consents'];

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
export type SavedPart = 'nickname' | 'avatar';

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
Saves the changes: the nickname, then the avatar. `onStepSaved` receives the profile as stored after each
request; when a later request fails, the error tells which parts were saved (`PartialSaveError`). Returns the
profile as saved.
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
Puts a profile the API just returned in the cache. A GET /me still in flight is cancelled first: answered
later, it would put back the profile as it was before the save. `shouldKeepCachedConsents`: the request did not
change the consents (nickname, avatar), so the cached ones stay, as they may have been saved meanwhile by their
switches (`saveConsentAndCache`) and be newer than the ones this response read.
*/
async function cacheSavedProfile(
  queryClient: QueryClient,
  profile: Profile,
  shouldKeepCachedConsents = false,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: profileQueryKey() });
  queryClient.setQueryData<Profile>(profileQueryKey(), (cached) =>
    shouldKeepCachedConsents && cached !== undefined
      ? { ...profile, consents: cached.consents }
      : profile,
  );
}

function isNoAnswer(error: unknown): boolean {
  const reason = error instanceof PartialSaveError ? error.reason : error;
  return reason instanceof ApiError && reason.status === 0;
}

/**
Saves the changes and caches the profile as last stored, even when a later request fails (nickname saved,
image refused).
*/
export async function saveProfileAndCache(
  queryClient: QueryClient,
  changes: ProfileChanges,
): Promise<void> {
  let saved: Profile | undefined;
  const cacheSaved = async (): Promise<void> => {
    // Also after a partial save: the form compares its inputs with what is really stored.
    if (saved !== undefined) {
      await cacheSavedProfile(queryClient, saved, true);
    }
  };
  try {
    await saveProfile(changes, (profile) => {
      saved = profile;
    });
  } catch (error: unknown) {
    await cacheSaved();
    // No answer (lost connection, timeout): the server may have saved the change even so. Read the profile
    // again (after caching, which cancels the reads in flight), so that the screens show what is stored.
    if (isNoAnswer(error)) {
      await queryClient.invalidateQueries({ queryKey: profileQueryKey() });
    }
    throw error;
  }
  await cacheSaved();
}

/**
Saves one consent (`PUT /me/consents` with that choice only: the other one is left as it is) and caches the
profile as stored, so the switch shows the stored choice. When the request fails, the profile is read again
(the switch shows what is really stored), then the error is thrown.
*/
export async function saveConsentAndCache(
  queryClient: QueryClient,
  name: ConsentName,
  isGranted: boolean,
): Promise<void> {
  const choice =
    name === 'geolocation' ? { geolocation: isGranted } : { notificationsEmail: isGranted };
  let profile: Profile;
  try {
    profile = await api.request<Profile>('PUT', '/me/consents', choice);
  } catch (error: unknown) {
    // The choice may be stored even so (an answer lost or too late): read again what is stored, so that the
    // switch shows it.
    await queryClient.invalidateQueries({ queryKey: profileQueryKey() });
    throw error;
  }
  await cacheSavedProfile(queryClient, profile);
}
