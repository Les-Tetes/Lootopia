import { describe, expect, it } from '@jest/globals';

import {
  AVATAR_RULES_MESSAGE,
  MIXED_SCRIPTS_MESSAGE,
  changesFrom,
  initialValues,
  profileSchema,
} from './profile-schema';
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

function nicknameError(nickname: string): string | undefined {
  return profileSchema.shape.nickname.safeParse(nickname).error?.issues[0]?.message;
}

describe('profileSchema.nickname: look-alike nicknames', () => {
  it('parse_latinNicknameWithACyrillicLetter_isRefused', () => {
    expect(nicknameError('Expl\u{43E}rer_42')).toBe(MIXED_SCRIPTS_MESSAGE);
  });

  it('parse_cyrillicOnlyNickname_isAccepted', () => {
    expect(nicknameError('Исследователь')).toBeUndefined();
  });

  it('parse_accentedLatinNickname_isAccepted', () => {
    expect(nicknameError('Élodie_Été')).toBeUndefined();
  });
});

describe('changesFrom', () => {
  it('changesFrom_untouchedValues_isEmpty', () => {
    const profile = aProfile();

    expect(changesFrom(profile, initialValues(profile))).toEqual({});
  });

  it('changesFrom_changedNickname_keepsIt', () => {
    const profile = aProfile();
    const values = { ...initialValues(profile), nickname: 'Pirate' };

    expect(changesFrom(profile, values)).toEqual({ nickname: 'Pirate' });
  });

  it('changesFrom_savedNicknameChangedButUserDidNotTouchIt_isEmpty', () => {
    const renamedElsewhere = aProfile({ nickname: 'Corsaire' });
    const values = { ...initialValues(aProfile()) };

    expect(changesFrom(renamedElsewhere, values, () => false)).toEqual({});
  });

  it('changesFrom_userChangedValueEqualToSaved_isEmpty', () => {
    const saved = aProfile({ nickname: 'Pirate' });
    const values = { ...initialValues(saved), nickname: 'Pirate' };

    expect(changesFrom(saved, values, () => true)).toEqual({});
  });
});
