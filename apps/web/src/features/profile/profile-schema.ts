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
A field of the form, as `changesFrom` asks whether the user changed it.
*/
export type ProfileField = keyof ProfileValues;

/**
What to send: a field the user changed (`isChangedByUser`) whose value differs from the saved profile. A value
the user never touched is not sent even when the saved profile changed meanwhile (another tab, another device):
the form must not record a choice, a consent above all, that the user did not make here.
*/
export function changesFrom(
  profile: Profile,
  values: ProfileValues,
  isChangedByUser: (field: ProfileField) => boolean = () => true,
): ProfileChanges {
  const saved = initialValues(profile);
  const isChanged = (field: ProfileField, value: unknown, savedValue: unknown): boolean =>
    value !== savedValue && isChangedByUser(field);
  return {
    ...(isChanged('nickname', values.nickname, saved.nickname) && { nickname: values.nickname }),
    ...(values.avatar !== null && { avatar: values.avatar }),
    ...(isChanged('geolocation', values.geolocation, saved.geolocation) && {
      geolocation: values.geolocation,
    }),
    ...(isChanged('notificationsEmail', values.notificationsEmail, saved.notificationsEmail) && {
      notificationsEmail: values.notificationsEmail,
    }),
  };
}
