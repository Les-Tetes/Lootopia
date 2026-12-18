// Integration test of PUT /me/consents (issue #32, CU6.1, RG-05, RG-26): one dated row per change.
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { PROFILE_WRITE_LIMITS } from './profile-write-limits';
import { bodyOf, useProfileTestApp } from './testing/profile-test-app';

import type { RegisteredPlayer } from '../auth/testing/auth-test-app';

const app = useProfileTestApp(path.resolve('apps/api/uploads/profile-consents-spec'));

interface ConsentRow {
  type: string;
  granted: boolean;
  consentedAt: Date;
}

async function historyOf(player: RegisteredPlayer): Promise<ConsentRow[]> {
  return await app.database().query<ConsentRow>(
    `SELECT type, accorde AS "granted", date_consentement AS "consentedAt"
     FROM consentement WHERE id_utilisateur = $1 ORDER BY date_consentement, type`,
    [player.id],
  );
}

async function putConsents(player: RegisteredPlayer, body: unknown): Promise<Response> {
  return await fetch(app.url('/api/v1/me/consents'), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${player.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('PUT /me/consents (CU6.1)', () => {
  it('updateConsents_grantGeolocation_insertsOneDatedRow', async () => {
    const player = await app.player();
    const before = Date.now();

    const response = await putConsents(player, { geolocation: true });

    expect(response.status).toBe(200);
    const history = await historyOf(player);
    expect(history).toMatchObject([{ type: 'GEOLOCALISATION', granted: true }]);
    expect(history[0]?.consentedAt.getTime()).toBeGreaterThanOrEqual(before - 5000);
    const profile = (await response.json()) as {
      consents: { geolocation: { granted: boolean; changedAt: string } };
    };
    expect(profile.consents.geolocation.granted).toBe(true);
    expect(new Date(profile.consents.geolocation.changedAt).getTime()).toBe(
      history[0]?.consentedAt.getTime(),
    );
  });

  it('updateConsents_sameValueTwice_insertsNothingTheSecondTime', async () => {
    const player = await app.player();
    await putConsents(player, { geolocation: true });

    const response = await putConsents(player, { geolocation: true });

    expect(response.status).toBe(200);
    await expect(historyOf(player)).resolves.toHaveLength(1);
  });

  it('updateConsents_withdrawNeverGranted_insertsNothing', async () => {
    const player = await app.player();

    await putConsents(player, { geolocation: false, notificationsEmail: false });

    await expect(historyOf(player)).resolves.toHaveLength(0);
  });
});

describe('PUT /me/consents: changes and withdrawals (CU6.1, RG-05)', () => {
  it('updateConsents_withdrawGeolocation_keepsGrantAndAddsWithdrawal', async () => {
    const player = await app.player();
    await putConsents(player, { geolocation: true });

    const response = await putConsents(player, { geolocation: false });

    await expect(historyOf(player)).resolves.toMatchObject([
      { type: 'GEOLOCALISATION', granted: true },
      { type: 'GEOLOCALISATION', granted: false },
    ]);
    await expect(response.json()).resolves.toMatchObject({
      consents: { geolocation: { granted: false } },
    });
  });

  it('updateConsents_bothTypes_insertsOneRowPerType', async () => {
    const player = await app.player();

    const response = await putConsents(player, { geolocation: true, notificationsEmail: true });

    await expect(historyOf(player)).resolves.toMatchObject([
      { type: 'GEOLOCALISATION', granted: true },
      { type: 'NOTIFICATIONS_EMAIL', granted: true },
    ]);
    await expect(response.json()).resolves.toMatchObject({
      consents: { geolocation: { granted: true }, notificationsEmail: { granted: true } },
    });
  });

  it('updateConsents_concurrentChanges_lastRowIsTheLastChoice', async () => {
    const player = await app.player();

    await Promise.all([
      putConsents(player, { geolocation: true }),
      putConsents(player, { geolocation: false }),
      putConsents(player, { geolocation: true }),
    ]);

    const history = await historyOf(player);
    const profile = await bodyOf<{ consents: { geolocation: { granted: boolean } } }>(
      app.me(player),
    );
    expect(profile.consents.geolocation.granted).toBe(history.at(-1)?.granted ?? false);
    const dates = history.map((row) => row.consentedAt.getTime());
    expect(new Set(dates).size).toBe(dates.length);
  });
});

describe('PUT /me/consents: invalid input', () => {
  it.each([
    { name: 'a string', body: { geolocation: 'yes' }, field: 'geolocation' },
    { name: 'null', body: { notificationsEmail: null }, field: 'notificationsEmail' },
    { name: 'an unknown field', body: { marketing: true }, field: 'marketing' },
  ])('updateConsents_with $name, returns 400', async ({ body, field }) => {
    const player = await app.player();

    const response = await putConsents(player, body);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field }],
    });
    await expect(historyOf(player)).resolves.toHaveLength(0);
  });

  it('updateConsents_noSession_returns401', async () => {
    const response = await fetch(app.url('/api/v1/me/consents'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ geolocation: true }),
    });

    expect(response.status).toBe(401);
  });
});

describe('PUT /me/consents: write limit per user (security)', () => {
  it('updateConsents_pastTheLimitPerUser_returns429WithRetryAfterAndOtherPlayersGoOn', async () => {
    const player = await app.player();
    const other = await app.player();
    const { limit } = PROFILE_WRITE_LIMITS.consents;
    const statuses: number[] = [];
    for (let index = 0; index < limit; index += 1) {
      const response = await putConsents(player, { geolocation: index % 2 === 0 });
      statuses.push(response.status);
    }

    const refused = await putConsents(player, { geolocation: true });
    const otherResponse = await putConsents(other, { geolocation: true });

    expect(new Set(statuses)).toEqual(new Set([200]));
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(0);
    await expect(refused.json()).resolves.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(otherResponse.status).toBe(200);
  });
});
