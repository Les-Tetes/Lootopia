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

  it('changesFrom_savedConsentChangedButUserDidNotTouchIt_isEmpty', () => {
    const withdrawn = aProfile({
      consents: {
        geolocation: { granted: false, changedAt: '2026-03-15T10:00:00.000Z' },
        notificationsEmail: { granted: false, changedAt: null },
      },
    });
    const values = { ...initialValues(withdrawn), geolocation: true };

    expect(changesFrom(withdrawn, values, () => false)).toEqual({});
  });

  it('changesFrom_userChangedValueEqualToSaved_isEmpty', () => {
    const saved = aProfile({ nickname: 'Pirate' });
    const values = { ...initialValues(saved), nickname: 'Pirate' };

    expect(changesFrom(saved, values, () => true)).toEqual({});
  });
});
