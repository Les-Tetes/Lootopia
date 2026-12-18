import { z } from 'zod';

import { registerSchema } from '@/features/auth/auth-schemas';

import type { Profile, ProfileChanges } from './profile-api';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export const AVATAR_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const AVATAR_RULES_MESSAGE =
  'L’avatar doit être une image JPEG, PNG ou WebP de 5 Mo au plus.';

export function isAcceptableAvatar(file: File): boolean {
  return AVATAR_TYPES.includes(file.type) && file.size <= MAX_AVATAR_BYTES;
}

export const profileSchema = z.object({
  // Same rules as at sign-up (CU1.1).
  nickname: registerSchema.shape.nickname,
  // Checked here to answer at once; the API checks the content of the file again.
  avatar: z.instanceof(File).refine(isAcceptableAvatar, AVATAR_RULES_MESSAGE).nullable(),
  geolocation: z.boolean(),
  notificationsEmail: z.boolean(),
});

export type ProfileValues = z.infer<typeof profileSchema>;

export function initialValues(profile: Profile): ProfileValues {
  return {
    nickname: profile.nickname,
    avatar: null,
    geolocation: profile.consents.geolocation.granted,
    notificationsEmail: profile.consents.notificationsEmail.granted,
  };
}

/**
What changed from the saved profile: only these values are sent.
*/
export function changesFrom(profile: Profile, values: ProfileValues): ProfileChanges {
  const initial = initialValues(profile);
  return {
    ...(values.nickname !== initial.nickname && { nickname: values.nickname }),
    ...(values.avatar !== null && { avatar: values.avatar }),
    ...(values.geolocation !== initial.geolocation && { geolocation: values.geolocation }),
    ...(values.notificationsEmail !== initial.notificationsEmail && {
      notificationsEmail: values.notificationsEmail,
    }),
  };
}
