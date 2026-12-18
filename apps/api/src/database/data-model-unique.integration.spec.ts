// Integration test of the unique constraints and composite keys of the data model
// (specification § 7.2 and § 7.3): each one rejects a duplicate.
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import {
  createHunt,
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

// Runs the same INSERT twice: the second one must hit a unique constraint.
async function expectDuplicateRejected(
  tx: Transaction,
  insert: string,
  values: unknown[],
): Promise<void> {
  await tx.query(insert, values);

  await expect(tx.query(insert, values)).rejects.toMatchObject(UNIQUE_VIOLATION);
}

describe('unique constraints of the accounts', () => {
  it('reject a duplicate user e-mail', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const email = `player-${randomUUID()}@example.test`;
      await createUser(tx, email);

      await expect(createUser(tx, email)).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('reject an e-mail that only differs by its case', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const email = `Alice-${randomUUID()}@Example.test`;
      await createUser(tx, email);

      await expect(createUser(tx, email.toLowerCase())).rejects.toThrow(
        /utilisateur_email_lower_key/u,
      );
    });
  });

  it('reject a duplicate session token hash', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expectDuplicateRejected(
        tx,
        `INSERT INTO session (jeton_hash, agent_utilisateur, date_expiration, id_utilisateur)
         VALUES ('same-hash', 'jest', now(), $1)`,
        [await createUser(tx)],
      );
    });
  });

  it('reject a duplicate token hash', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expectDuplicateRejected(
        tx,
        `INSERT INTO jeton (type, jeton_hash, date_expiration, id_utilisateur)
         VALUES ('REINITIALISATION_MDP', 'same-hash', now(), $1)`,
        [await createUser(tx)],
      );
    });
  });

  it('reject a duplicate data export link hash', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expectDuplicateRejected(
        tx,
        `INSERT INTO demande_export (lien_hash, statut, id_utilisateur)
         VALUES ('same-hash', 'DISPONIBLE', $1)`,
        [await createUser(tx)],
      );
    });
  });

  it('reject the same role given twice to a user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expectDuplicateRejected(
        tx,
        "INSERT INTO posseder (id_utilisateur, code_role) VALUES ($1, 'JOUEUR')",
        [await createUser(tx)],
      );
    });
  });
});

describe('unique constraints of the hunts and participations', () => {
  it('reject a duplicate hunt access code', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const organizerId = await createUser(tx);
      await createHunt(tx, organizerId, 'CODE42');

      await expect(createHunt(tx, organizerId, 'CODE42')).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('reject a user in the access list of a hunt twice', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);

      await expectDuplicateRejected(
        tx,
        "INSERT INTO filtrer (id_chasse, id_utilisateur, type_liste) VALUES ($1, $2, 'AUTORISE')",
        [huntId, playerId],
      );
    });
  });

  it('reject a second participation of a user in the same hunt', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await createParticipation(tx, playerId, huntId);

      await expect(createParticipation(tx, playerId, huntId)).rejects.toMatchObject(
        UNIQUE_VIOLATION,
      );
    });
  });

  it('reject the same arrival rank twice in a hunt', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      const otherPlayerId = await createUser(tx);
      await createParticipation(tx, playerId, huntId, 1);

      await expect(createParticipation(tx, otherPlayerId, huntId, 1)).rejects.toMatchObject(
        UNIQUE_VIOLATION,
      );
    });
  });
});

describe('composite keys of the game progress', () => {
  it('reject a step validated twice by a participation', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId, stepId } = await createParticipationAndStep(tx);

      await expectDuplicateRejected(
        tx,
        `INSERT INTO valider (id_participation, id_etape, date_validation, mode)
         VALUES ($1, $2, now(), 'POSITION')`,
        [participationId, stepId],
      );
    });
  });

  it('reject a hint revealed twice by a participation', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId, stepId } = await createParticipationAndStep(tx);
      const hint = await one<{ id: string }>(
        tx,
        `INSERT INTO indice (ordre, type, contenu, id_etape)
         VALUES (1, 'TEXTE', 'Look up', $1) RETURNING id_indice AS id`,
        [stepId],
      );

      await expectDuplicateRejected(
        tx,
        'INSERT INTO reveler (id_participation, id_indice, penalite_s) VALUES ($1, $2, 300)',
        [participationId, hint.id],
      );
    });
  });

  it('reject a badge obtained twice by a user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      const badge = await one<{ id: string }>(
        tx,
        `INSERT INTO badge (nom, description, portee, condition_obtention)
         VALUES ('Explorer', 'First hunt', 'GLOBALE', 'FIRST_HUNT') RETURNING id_badge AS id`,
      );

      await expectDuplicateRejected(
        tx,
        'INSERT INTO obtenir (id_utilisateur, id_badge) VALUES ($1, $2)',
        [userId, badge.id],
      );
    });
  });
});

// The position constraints are deferred (a reordering swaps positions): the check is forced here.
async function expectDeferredDuplicateRejected(
  tx: Transaction,
  insert: string,
  values: unknown[],
): Promise<void> {
  await tx.query(insert, values);
  await tx.query(insert, values);

  await expect(tx.query('SET CONSTRAINTS ALL IMMEDIATE')).rejects.toMatchObject(UNIQUE_VIOLATION);
}

describe('unique positions (RG-08)', () => {
  it('reject two steps at the same position of a hunt', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expectDeferredDuplicateRejected(
        tx,
        `INSERT INTO etape (ordre, titre, latitude, longitude, mode_validation, id_chasse)
         VALUES (1, 'Step', 48.85, 2.35, 'POSITION', $1)`,
        [huntId],
      );
    });
  });

  it('reject two hints at the same position of a step', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { stepId } = await createParticipationAndStep(tx);

      await expectDeferredDuplicateRejected(
        tx,
        `INSERT INTO indice (ordre, type, contenu, id_etape) VALUES (1, 'TEXTE', 'Look up', $1)`,
        [stepId],
      );
    });
  });

  it('reject two options at the same position of a step', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { stepId } = await createParticipationAndStep(tx);

      await expectDeferredDuplicateRejected(
        tx,
        `INSERT INTO option_qcm (ordre, libelle, est_correcte, id_etape) VALUES (1, 'A', true, $1)`,
        [stepId],
      );
    });
  });

  it('accept swapping two positions inside one transaction (deferred check)', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);
      await tx.query(
        `INSERT INTO etape (ordre, titre, latitude, longitude, mode_validation, id_chasse)
         VALUES (1, 'A', 48.85, 2.35, 'POSITION', $1), (2, 'B', 48.85, 2.35, 'POSITION', $1)`,
        [huntId],
      );

      await tx.query('UPDATE etape SET ordre = 3 - ordre WHERE id_chasse = $1', [huntId]);

      // Force the deferred check now: the transaction is rolled back, so it would never run otherwise.
      await expect(tx.query('SET CONSTRAINTS ALL IMMEDIATE')).resolves.toBeDefined();

      const rows = await tx.query('SELECT titre FROM etape WHERE id_chasse = $1 ORDER BY ordre', [
        huntId,
      ]);
      expect(rows.rows).toEqual([{ titre: 'B' }, { titre: 'A' }]);
    });
  });
});
