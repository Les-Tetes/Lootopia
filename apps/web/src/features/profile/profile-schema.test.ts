import { describe, expect, it } from '@jest/globals';

import { AVATAR_RULES_MESSAGE, changesFrom, initialValues, profileSchema } from './profile-schema';
import { aProfile } from './profile-test-data';

function avatarError(file: File): string | undefined {
  const result = profileSchema.shape.avatar.safeParse(file);
  return result.error?.issues[0]?.message;
}

describe('profileSchema.avatar', () => {
  it('parse_pngUnderFiveMegabytes_isAccepted', () => {
    expect(avatarError(new File(['png'], 'a.png', { type: 'image/png' }))).toBeUndefined();
  });

  it('parse_gifFile_recallsFormatsAndSize', () => {
    expect(avatarError(new File(['gif'], 'a.gif', { type: 'image/gif' }))).toBe(
      AVATAR_RULES_MESSAGE,
    );
  });

  it('parse_fileOverFiveMegabytes_recallsFormatsAndSize', () => {
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.jpg', { type: 'image/jpeg' });

    expect(avatarError(file)).toBe(AVATAR_RULES_MESSAGE);
  });
});

describe('changesFrom', () => {
  it('changesFrom_untouchedValues_isEmpty', () => {
    const profile = aProfile();

    expect(changesFrom(profile, initialValues(profile))).toEqual({});
  });

  it('changesFrom_changedNicknameAndConsent_keepsOnlyThem', () => {
    const profile = aProfile();
    const values = { ...initialValues(profile), nickname: 'Pirate', geolocation: false };

    expect(changesFrom(profile, values)).toEqual({ nickname: 'Pirate', geolocation: false });
  });
});
