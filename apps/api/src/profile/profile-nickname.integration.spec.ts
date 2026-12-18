// Look-alike nicknames on PATCH /me (issue #32, security review): NFKC form stored, no mix of Latin, Greek
// and Cyrillic letters, so that a player cannot take a nickname that looks exactly like another one.
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { useProfileTestApp } from './testing/profile-test-app';

import type { RegisteredPlayer } from '../auth/testing/auth-test-app';

const app = useProfileTestApp(path.resolve('apps/api/uploads/profile-nickname-spec'));

const FULLWIDTH_OFFSET = 0xfe_e0;

// Fullwidth form of a nickname made of ASCII letters, digits and '_' ('Ab_1' -> 'Ａｂ＿１'): same shapes,
// other code points.
function fullwidth(text: string): string {
  return text.replaceAll(/\w/gu, (char) =>
    String.fromCodePoint((char.codePointAt(0) ?? 0) + FULLWIDTH_OFFSET),
  );
}

async function nicknameOf(player: RegisteredPlayer): Promise<string | undefined> {
  const [row] = await app
    .database()
    .query<{ nickname: string }>(
      'SELECT pseudo AS "nickname" FROM utilisateur WHERE id_utilisateur = $1',
      [player.id],
    );
  return row?.nickname;
}

describe('PATCH /me: look-alike nicknames (security)', () => {
  it('updateMe_fullwidthFormOfAnotherNickname_returns409NicknameTaken', async () => {
    const owner = await app.player();
    const player = await app.player();
    const lookAlike = fullwidth(String(await nicknameOf(owner)));

    const response = await app.me(player, 'PATCH', { nickname: lookAlike });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ code: 'NICKNAME_TAKEN' });
  });

  it('updateMe_mathematicalBoldNickname_storesItsNfkcForm', async () => {
    const player = await app.player();
    const suffix = player.id.slice(0, 8);

    const response = await app.me(player, 'PATCH', { nickname: `𝐁𝐨𝐥𝐝_${suffix}` });

    expect(response.status).toBe(200);
    await expect(nicknameOf(player)).resolves.toBe(`Bold_${suffix}`);
  });

  it('updateMe_latinNicknameWithACyrillicLetter_returns400', async () => {
    const player = await app.player();
    const before = await nicknameOf(player);

    // 'Explоrer' with a Cyrillic 'о' (U+043E).
    const response = await app.me(player, 'PATCH', { nickname: 'Expl\u{43E}rer_42' });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'nickname' }],
    });
    await expect(nicknameOf(player)).resolves.toBe(before);
  });

  it.each([
    { name: 'Cyrillic letters only', nickname: 'Исследователь' },
    { name: 'accented Latin letters', nickname: 'Élodie_Été' },
    { name: 'Greek letters only', nickname: 'Εξερευνητής' },
  ])('updateMe_nicknameWith $name, returns 200', async ({ nickname }) => {
    const player = await app.player();
    const unique = `${nickname}${player.id.replaceAll(/\D/gu, '').slice(0, 6)}`;

    const response = await app.me(player, 'PATCH', { nickname: unique });

    expect(response.status).toBe(200);
  });
});
