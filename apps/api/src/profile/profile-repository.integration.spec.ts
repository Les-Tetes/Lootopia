// Integration test of the writes of the profile on a real PostgreSQL server (issue #32, CU6.1, RG-03, RG-05):
// an anonymized account is never written, an unchanged nickname writes nothing, and two consents of the
// same type saved one right after the other keep their order.
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { ProfileRepository } from './profile.repository';
import { useProfileTestApp } from './testing/profile-test-app';

import type { RegisteredPlayer } from '../auth/testing/auth-test-app';

const app = useProfileTestApp(path.resolve('apps/api/uploads/profile-repository-spec'));

const AVATAR_URL = '/api/v1/files/0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';

// Anonymizes the account for the duration of the callback, then restores it: the test cleanup finds
// the accounts by e-mail address.
async function whileAnonymized(
  player: RegisteredPlayer,
  callback: () => Promise<void>,
): Promise<void> {
  const database = app.database();
  const [saved] = await database.query<{ hash: string; nickname: string }>(
    'SELECT mdp_hash AS hash, pseudo AS nickname FROM utilisateur WHERE id_utilisateur = $1',
    [player.id],
  );
  await database.query(
    `UPDATE utilisateur SET statut_compte = 'ANONYMISE', email = NULL, mdp_hash = NULL,
       pseudo = NULL, avatar_url = NULL WHERE id_utilisateur = $1`,
    [player.id],
  );
  try {
    await callback();
  } finally {
    await database.query(
      `UPDATE utilisateur SET statut_compte = 'ACTIF', email = $2, mdp_hash = $3, pseudo = $4
       WHERE id_utilisateur = $1`,
      [player.id, player.email, saved?.hash, saved?.nickname],
    );
  }
}

describe('ProfileRepository avatar and consent writes (CU6.1)', () => {
  it('replaceAvatarUrl_anonymizedAccount_returnsUndefinedAndWritesNothing', async () => {
    const player = await app.player();
    const repository = new ProfileRepository(app.database());

    await whileAnonymized(player, async () => {
      await expect(repository.replaceAvatarUrl(player.id, AVATAR_URL)).resolves.toBeUndefined();
      const rows = await app
        .database()
        .query('SELECT 1 FROM utilisateur WHERE id_utilisateur = $1 AND avatar_url IS NOT NULL', [
          player.id,
        ]);
      expect(rows).toHaveLength(0);
    });
  });

  it('replaceAvatarUrl_activeAccount_returnsPreviousUrl', async () => {
    const player = await app.player();
    const repository = new ProfileRepository(app.database());

    await expect(repository.replaceAvatarUrl(player.id, AVATAR_URL)).resolves.toEqual({
      previousUrl: null,
    });
    await expect(repository.replaceAvatarUrl(player.id, `${AVATAR_URL}1`)).resolves.toEqual({
      previousUrl: AVATAR_URL,
    });
  });

  it('recordConsents_anonymizedAccount_insertsNothing', async () => {
    const player = await app.player();
    const repository = new ProfileRepository(app.database());

    await whileAnonymized(player, async () => {
      await repository.recordConsents(player.id, { geolocation: true });
      const rows = await app
        .database()
        .query('SELECT 1 FROM consentement WHERE id_utilisateur = $1', [player.id]);
      expect(rows).toHaveLength(0);
    });
  });
});

describe('ProfileRepository.updateNickname (CU6.1)', () => {
  it('updateNickname_anonymizedAccount_failsNothing', async () => {
    const player = await app.player();
    const repository = new ProfileRepository(app.database());

    await whileAnonymized(player, async () => {
      await expect(repository.updateNickname(player.id, 'Ghost_1')).resolves.toBeUndefined();
      const rows = await app
        .database()
        .query('SELECT 1 FROM utilisateur WHERE id_utilisateur = $1 AND pseudo IS NOT NULL', [
          player.id,
        ]);
      expect(rows).toHaveLength(0);
    });
  });

  it('updateNickname_unchangedNickname_writesNoRowVersion', async () => {
    const player = await app.player();
    const repository = new ProfileRepository(app.database());
    const versionOf = async (): Promise<string | undefined> => {
      const [row] = await app
        .database()
        .query<{ version: string }>(
          'SELECT xmin::text AS version FROM utilisateur WHERE id_utilisateur = $1',
          [player.id],
        );
      return row?.version;
    };
    const profile = await repository.findProfile(player.id);
    const before = await versionOf();

    await repository.updateNickname(player.id, String(profile?.nickname));

    await expect(versionOf()).resolves.toBe(before);
  });
});

describe('consent dates (RG-05)', () => {
  it('consentInsert_twoRowsOfOneTypeInTheSameMillisecond_areStrictlyOrdered', async () => {
    const player = await app.player();
    const dates = await app.database().transaction(async (transaction) => {
      const insert = `INSERT INTO consentement (type, accorde, id_utilisateur)
        VALUES ('GEOLOCALISATION', $2, $1) RETURNING date_consentement AS "date"`;
      const [first] = await transaction.query<{ date: Date }>(insert, [player.id, true]);
      const [second] = await transaction.query<{ date: Date }>(insert, [player.id, false]);
      return [first?.date.getTime() ?? 0, second?.date.getTime() ?? 0];
    });

    expect(dates[1]).toBeGreaterThan(dates[0] ?? Infinity);
  });

  it('updateConsents_withdrawalRightAfterGrant_leavesWithdrawnAsCurrentChoice', async () => {
    const player = await app.player();
    const repository = new ProfileRepository(app.database());

    for (let round = 0; round < 10; round += 1) {
      await repository.recordConsents(player.id, { geolocation: true });
      await repository.recordConsents(player.id, { geolocation: false });
      const profile = await repository.findProfile(player.id);
      expect(profile?.consents.geolocation.granted).toBe(false);
    }
  });
});
