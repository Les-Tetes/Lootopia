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

export const MIXED_SCRIPTS_MESSAGE =
  'Le pseudo ne peut pas mêler des lettres latines, grecques et cyrilliques.';

const LOOK_ALIKE_SCRIPTS = [/\p{Script=Latin}/u, /\p{Script=Greek}/u, /\p{Script=Cyrillic}/u];

/**
True for a nickname that mixes Latin, Greek and Cyrillic letters, which share most of their shapes
('Explоrer' with a Cyrillic 'о' looks like 'Explorer'): the API refuses it too.
*/
export function isMixingLookAlikeScripts(value: string): boolean {
  return LOOK_ALIKE_SCRIPTS.filter((script) => script.test(value.normalize('NFKC'))).length > 1;
}

export const profileSchema = z.object({
  // Same rules as at sign-up (CU1.1), plus no look-alike nickname (the API also stores it in NFKC form).
  nickname: registerSchema.shape.nickname.refine(
    (value) => !isMixingLookAlikeScripts(value),
    MIXED_SCRIPTS_MESSAGE,
  ),
  // Checked here to answer at once; the API checks the content of the file again.
  avatar: z.instanceof(File).refine(isAcceptableAvatar, AVATAR_RULES_MESSAGE).nullable(),
});

export type ProfileValues = z.infer<typeof profileSchema>;

export function initialValues(profile: Profile): ProfileValues {
  return {
    nickname: profile.nickname,
    avatar: null,
  };
}

/**
A field of the form, as `changesFrom` asks whether the user changed it.
*/
export type ProfileField = keyof ProfileValues;

/**
What to send: a field the user changed (`isChangedByUser`) whose value differs from the saved profile. A value
the user never touched is not sent even when the saved profile changed meanwhile (another tab, another device):
the form must not save back a stale value.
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
  };
}
