// Integration test of GET and PATCH /me (issue #32, CU6.1) on the whole API and a real database.
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { bodyOf, useProfileTestApp } from './testing/profile-test-app';

import type { RegisteredPlayer } from '../auth/testing/auth-test-app';

const app = useProfileTestApp(path.resolve('apps/api/uploads/profile-spec'));

async function nicknameOf(player: RegisteredPlayer): Promise<string | undefined> {
  const [row] = await app
    .database()
    .query<{ nickname: string }>(
      'SELECT pseudo AS "nickname" FROM utilisateur WHERE id_utilisateur = $1',
      [player.id],
    );
  return row?.nickname;
}

describe('GET /me (CU6.1)', () => {
  it('getMe_validSession_returnsOwnProfileWithoutSecrets', async () => {
    const player = await app.player();

    const response = await app.me(player);

    expect(response.status).toBe(200);
    const json = (await response.json()) as Record<string, unknown>;
    expect(json).toMatchObject({
      id: player.id,
      email: player.email,
      avatarFileId: null,
      crownBalance: 0,
      consents: {
        geolocation: { granted: false, changedAt: null },
        notificationsEmail: { granted: false, changedAt: null },
      },
    });
    expect(typeof json['nickname']).toBe('string');
    const createdAt = Date.parse(String(json['createdAt']));
    expect(Number.isNaN(createdAt)).toBe(false);
    // No password hash, role, status or other column than the profile ones.
    expect(Object.keys(json)).toHaveLength(7);
  });

  it('getMe_twoPlayers_eachReadsOnlyOwnProfile', async () => {
    const first = await app.player();
    const second = await app.player();

    const firstProfile = await bodyOf<{ id: string; email: string }>(app.me(first));
    const secondProfile = await bodyOf<{ id: string; email: string }>(app.me(second));

    expect(firstProfile).toMatchObject({ id: first.id, email: first.email });
    expect(secondProfile).toMatchObject({ id: second.id, email: second.email });
  });

  it('getMe_noSession_returns401', async () => {
    const response = await fetch(app.url('/api/v1/me'));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});

describe('PATCH /me (CU6.1)', () => {
  it('updateMe_newNickname_returnsUpdatedProfile', async () => {
    const player = await app.player();
    const nickname = `New_${player.id.slice(0, 8)}`;

    const response = await app.me(player, 'PATCH', { nickname });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ id: player.id, nickname });
    await expect(nicknameOf(player)).resolves.toBe(nickname);
  });

  it('updateMe_nicknameTakenInAnotherCase_returns409NicknameTaken', async () => {
    const owner = await app.player();
    const player = await app.player();
    const before = await nicknameOf(player);
    const taken = String(await nicknameOf(owner)).toUpperCase();

    const response = await app.me(player, 'PATCH', { nickname: taken });

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      code: 'NICKNAME_TAKEN',
      errors: [{ field: 'nickname', message: 'This nickname is already used.' }],
    });
    await expect(nicknameOf(player)).resolves.toBe(before);
  });

  it('updateMe_ownNicknameInAnotherCase_returns200', async () => {
    const player = await app.player();
    const upper = String(await nicknameOf(player)).toUpperCase();

    const response = await app.me(player, 'PATCH', { nickname: upper });

    expect(response.status).toBe(200);
    await expect(nicknameOf(player)).resolves.toBe(upper);
  });
});

describe('PATCH /me: nickname rules (CU6.1)', () => {
  it.each([
    { length: 3, status: 200 },
    { length: 30, status: 200 },
  ])('updateMe_nickname of $length characters_returns $status', async ({ length, status }) => {
    const player = await app.player();
    const nickname = player.id.replaceAll('-', '').slice(0, length);

    const response = await app.me(player, 'PATCH', { nickname });

    expect(response.status).toBe(status);
  });

  it.each([
    { name: '2 characters', nickname: 'ab' },
    { name: '31 characters', nickname: 'a'.repeat(31) },
    { name: 'a space', nickname: 'two words' },
    { name: 'null', nickname: null },
  ])('updateMe_nickname with $name, returns 400', async ({ nickname }) => {
    const player = await app.player();

    const response = await app.me(player, 'PATCH', { nickname });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'nickname' }],
    });
  });
});

describe('PATCH /me: fields that are not the nickname', () => {
  it.each([
    { roles: ['ADMINISTRATEUR'] },
    { role: 'ADMINISTRATEUR' },
    { accountStatus: 'ACTIF' },
    { crownBalance: 1_000_000 },
    { email: 'other@example.test' },
  ])('updateMe_forbiddenField %o_returns400AndChangesNothing', async (forbidden) => {
    const player = await app.player();
    const field = Object.keys(forbidden)[0];

    const response = await app.me(player, 'PATCH', { nickname: 'Never_saved', ...forbidden });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field }],
    });
    const [row] = await app.database().query<Record<string, unknown>>(
      `SELECT u.pseudo AS "nickname", u.email, u.solde_couronnes AS "crownBalance",
              u.statut_compte::text AS "status",
              ARRAY(SELECT code_role FROM posseder p WHERE p.id_utilisateur = u.id_utilisateur) AS "roles"
       FROM utilisateur u WHERE u.id_utilisateur = $1`,
      [player.id],
    );
    expect(row).toMatchObject({
      email: player.email,
      crownBalance: 0,
      status: 'ACTIF',
      roles: ['JOUEUR'],
    });
    expect(row?.['nickname']).not.toBe('Never_saved');
  });

  it('updateMe_emptyBody_returns200Unchanged', async () => {
    const player = await app.player();
    const before = await nicknameOf(player);

    const response = await app.me(player, 'PATCH', {});

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ nickname: before });
  });

  it('updateMe_noSession_returns401', async () => {
    const response = await fetch(app.url('/api/v1/me'), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: 'Nobody_here' }),
    });

    expect(response.status).toBe(401);
  });
});
