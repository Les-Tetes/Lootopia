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
Saves the changes, the nickname first: a nickname already used stops the save before anything else is changed.
Returns the profile as saved.
*/
export async function saveProfile(changes: ProfileChanges): Promise<Profile | undefined> {
  let saved: Profile | undefined;
  if (changes.nickname !== undefined) {
    saved = await api.request<Profile>('PATCH', '/me', { nickname: changes.nickname });
  }
  if (changes.avatar !== undefined) {
    const form = new FormData();
    form.append('file', changes.avatar);
    saved = await api.request<Profile>('PUT', '/me/avatar', form);
  }
  if (changes.geolocation !== undefined || changes.notificationsEmail !== undefined) {
    saved = await api.request<Profile>('PUT', '/me/consents', {
      geolocation: changes.geolocation,
      notificationsEmail: changes.notificationsEmail,
    });
  }
  return saved;
}

/**
Saves the changes and keeps the cached profile in step. When a request fails after others were saved
(nickname saved, image refused), the cached profile is marked stale: the profile page reads it again.
*/
export async function saveProfileAndCache(
  queryClient: QueryClient,
  changes: ProfileChanges,
): Promise<void> {
  try {
    const saved = await saveProfile(changes);
    if (saved !== undefined) {
      queryClient.setQueryData(profileQueryKey(), saved);
    }
  } catch (error: unknown) {
    // `refetchType: 'none'`: the form keeps the profile it started from until the user leaves it.
    await queryClient.invalidateQueries({ queryKey: profileQueryKey(), refetchType: 'none' });
    throw error;
  }
}
