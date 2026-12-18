// Integration test of the personal data constraints (RG-03, RG-05, § 8.7 of the specification).
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import {
  countRows,
  createParticipation,
  createParticipationAndStep,
  createPlayerAndHunt,
  createUser,
  one,
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

import type { Transaction } from './testing/data-model-fixtures';

const database = useTestDatabase();

// Empties the personal data of an account and marks it anonymized (RG-03).
const ANONYMIZE = `UPDATE utilisateur SET statut_compte = 'ANONYMISE', email = NULL, mdp_hash = NULL,
  pseudo = NULL, avatar_url = NULL WHERE id_utilisateur = $1`;

async function createConsent(tx: Transaction): Promise<string> {
  const consent = await one<{ id: string }>(
    tx,
    `INSERT INTO consentement (type, accorde, id_utilisateur)
     VALUES ('NOTIFICATIONS_EMAIL', true, $1) RETURNING id_consentement AS id`,
    [await createUser(tx)],
  );
  return consent.id;
}

// A validation in Position mode, with both coordinates; returns its key.
async function createPositionValidation(tx: Transaction): Promise<[string, string]> {
  const { participationId, stepId } = await createParticipationAndStep(tx);
  await tx.query(
    `INSERT INTO valider (id_participation, id_etape, date_validation, latitude, longitude, mode)
     VALUES ($1, $2, now(), 48.85, 2.35, 'POSITION')`,
    [participationId, stepId],
  );
  return [participationId, stepId];
}

describe('user personal data', () => {
  it('rejects a nickname already used with another case', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const firstId = await createUser(tx);
      const secondId = await createUser(tx);
      await tx.query("UPDATE utilisateur SET pseudo = 'Alice' WHERE id_utilisateur = $1", [
        firstId,
      ]);

      await expect(
        tx.query("UPDATE utilisateur SET pseudo = 'alice' WHERE id_utilisateur = $1", [secondId]),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('rejects an active account without a nickname', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      await expect(
        tx.query('UPDATE utilisateur SET pseudo = NULL WHERE id_utilisateur = $1', [userId]),
      ).rejects.toThrow(/utilisateur_donnees_nominatives/u);
    });
  });

  it('sets the last login date at signup', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      const user = await one<{ lastLoginAt: Date }>(
        tx,
        'SELECT derniere_connexion_le AS "lastLoginAt" FROM utilisateur WHERE id_utilisateur = $1',
        [userId],
      );

      expect(user.lastLoginAt).toBeInstanceOf(Date);
    });
  });

  it('accepts a session without a user agent', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      const session = await one(
        tx,
        `INSERT INTO session (jeton_hash, date_expiration, id_utilisateur)
         VALUES ('hash', now(), $1) RETURNING agent_utilisateur AS "userAgent"`,
        [userId],
      );

      expect(session).toEqual({ userAgent: null });
    });
  });
});

describe('account anonymization and deletion', () => {
  it('lets several anonymized accounts empty their personal data and keep their participations', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      const otherPlayerId = await createUser(tx);
      await createParticipation(tx, playerId, huntId);
      await createParticipation(tx, otherPlayerId, huntId);

      await tx.query(ANONYMIZE, [playerId]);
      await tx.query(ANONYMIZE, [otherPlayerId]);

      await expect(
        countRows(tx, 'FROM participation WHERE id_chasse = $1', [huntId]),
      ).resolves.toBe(2);
    });
  });

  it('rejects an anonymized account that keeps its e-mail', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const email = `kept-${randomUUID()}@example.test`;
      const userId = await createUser(tx, email);

      await expect(
        tx.query(
          `UPDATE utilisateur SET statut_compte = 'ANONYMISE', mdp_hash = NULL, pseudo = NULL,
           avatar_url = NULL WHERE id_utilisateur = $1`,
          [userId],
        ),
      ).rejects.toThrow(/utilisateur_donnees_nominatives/u);
    });
  });

  it('rejects an anonymized account that keeps its avatar', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.query(
        "UPDATE utilisateur SET avatar_url = 'avatars/player.png' WHERE id_utilisateur = $1",
        [userId],
      );

      await expect(
        tx.query(
          `UPDATE utilisateur SET statut_compte = 'ANONYMISE', email = NULL, mdp_hash = NULL,
           pseudo = NULL WHERE id_utilisateur = $1`,
          [userId],
        ),
      ).rejects.toThrow(/utilisateur_donnees_nominatives/u);
    });
  });
});

describe('sanctions and notes of an account', () => {
  it('keeps the sanction of a banned account when it is anonymized', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      const suspensionEndsAt = new Date('2027-01-31T00:00:00.000Z');
      await tx.query(
        `UPDATE utilisateur SET statut_compte = 'BANNI', motif_sanction = 'Cheating',
         fin_suspension = $2 WHERE id_utilisateur = $1`,
        [userId, suspensionEndsAt],
      );

      await tx.query(ANONYMIZE, [userId]);

      await expect(
        one(
          tx,
          `SELECT motif_sanction AS "sanctionReason", fin_suspension AS "suspensionEndsAt"
           FROM utilisateur WHERE id_utilisateur = $1`,
          [userId],
        ),
      ).resolves.toEqual({ sanctionReason: 'Cheating', suspensionEndsAt });
    });
  });

  it('deletes the notes an organizer wrote with their user row, not the player', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const organizerId = await createUser(tx);
      const playerId = await createUser(tx);
      await tx.query(
        "INSERT INTO note_orga (contenu, id_auteur, id_joueur) VALUES ('Fast player', $1, $2)",
        [organizerId, playerId],
      );

      await tx.query('DELETE FROM utilisateur WHERE id_utilisateur = $1', [organizerId]);

      await expect(countRows(tx, 'FROM note_orga WHERE id_joueur = $1', [playerId])).resolves.toBe(
        0,
      );
      await expect(
        countRows(tx, 'FROM utilisateur WHERE id_utilisateur = $1', [playerId]),
      ).resolves.toBe(1);
    });
  });
});

describe('location data', () => {
  it('rejects a granted GPS consent without its date', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId } = await createParticipationAndStep(tx);

      await expect(
        tx.query('UPDATE participation SET consentement_gps = true WHERE id_participation = $1', [
          participationId,
        ]),
      ).rejects.toThrow(/participation_consentement_gps_date/u);
    });
  });

  it('rejects erasing only the latitude of a validation, accepts erasing both coordinates', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const key = await createPositionValidation(tx);

      await expect(
        tx.query(
          'UPDATE valider SET latitude = NULL WHERE id_participation = $1 AND id_etape = $2',
          key,
        ),
      ).rejects.toThrow(/valider_coordonnees_completes/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const key = await createPositionValidation(tx);

      const erased = await one(
        tx,
        `UPDATE valider SET latitude = NULL, longitude = NULL
         WHERE id_participation = $1 AND id_etape = $2 RETURNING latitude, longitude`,
        key,
      );

      expect(erased).toEqual({ latitude: null, longitude: null });
    });
  });
});

describe('consent history', () => {
  it('rejects rewriting a consent', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const consentId = await createConsent(tx);

      await expect(
        tx.query('UPDATE consentement SET accorde = false WHERE id_consentement = $1', [consentId]),
      ).rejects.toThrow(/append-only/u);
    });
  });

  it('lets a consent be deleted with the account data', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const consentId = await createConsent(tx);

      await tx.query('DELETE FROM consentement WHERE id_consentement = $1', [consentId]);

      await expect(
        countRows(tx, 'FROM consentement WHERE id_consentement = $1', [consentId]),
      ).resolves.toBe(0);
    });
  });
});
