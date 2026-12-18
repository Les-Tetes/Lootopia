// Integration test of the security constraints: append-only histories, kept evidence,
// one export in progress (§ 8.7, RG-13, CU6.2 of the specification).
import { describe, expect, it } from '@jest/globals';

import {
  countRows,
  createParticipationAndStep,
  createPlayerAndHunt,
  createUser,
  RESTRICT_VIOLATION,
  one,
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

import type { Transaction } from './testing/data-model-fixtures';

const database = useTestDatabase();

async function createAuditEntry(tx: Transaction): Promise<string> {
  const entry = await one<{ id: string }>(
    tx,
    `INSERT INTO journal_audit (type_action, type_cible, id_cible, motif, id_acteur)
     VALUES ('BAN', 'USER', 'some-user', 'Spam', $1) RETURNING id_action AS id`,
    [await createUser(tx)],
  );
  return entry.id;
}

async function deleteUser(tx: Transaction, userId: string): Promise<void> {
  await tx.query('DELETE FROM utilisateur WHERE id_utilisateur = $1', [userId]);
}

describe('consent history', () => {
  it('dates a consent at insertion, even when the application sends an older date', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const consent = await one<{ consentedAt: Date }>(
        tx,
        `INSERT INTO consentement (type, accorde, date_consentement, id_utilisateur)
         VALUES ('NOTIFICATIONS_EMAIL', true, '2020-01-01T00:00:00Z', $1)
         RETURNING date_consentement AS "consentedAt"`,
        [await createUser(tx)],
      );

      expect(consent.consentedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    });
  });

  it('rejects emptying the consent table', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expect(tx.query('TRUNCATE "consentement"')).rejects.toThrow(/append-only/u);
    });
  });
});

describe('audit log', () => {
  it('rejects rewriting an entry', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const entryId = await createAuditEntry(tx);

      await expect(
        tx.query("UPDATE journal_audit SET motif = 'Changed' WHERE id_action = $1", [entryId]),
      ).rejects.toThrow(/append-only/u);
    });
  });

  it('lets an entry be deleted by the purge', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const entryId = await createAuditEntry(tx);

      await tx.query('DELETE FROM journal_audit WHERE id_action = $1', [entryId]);

      await expect(
        countRows(tx, 'FROM journal_audit WHERE id_action = $1', [entryId]),
      ).resolves.toBe(0);
    });
  });

  it('rejects emptying the audit log', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expect(tx.query('TRUNCATE "journal_audit"')).rejects.toThrow(/append-only/u);
    });
  });
});

describe('administrator of a processed item', () => {
  it('rejects deleting the administrator who processed a report', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      const adminId = await createUser(tx);
      await tx.query(
        `INSERT INTO signalement (motif, statut, id_auteur, id_chasse, id_admin)
         VALUES ('Other', 'TRAITE', $1, $2, $3)`,
        [playerId, huntId, adminId],
      );

      await expect(deleteUser(tx, adminId)).rejects.toMatchObject(RESTRICT_VIOLATION);
    });
  });

  it('rejects deleting the administrator who approved an organizer request', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const adminId = await createUser(tx);
      await tx.query(
        `INSERT INTO demande_orga (motivation, statut, id_demandeur, id_admin)
         VALUES ('I organize hunts', 'APPROUVEE', $1, $2)`,
        [await createUser(tx), adminId],
      );

      await expect(deleteUser(tx, adminId)).rejects.toMatchObject(RESTRICT_VIOLATION);
    });
  });

  it('rejects deleting the administrator who last changed a setting', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const adminId = await createUser(tx);
      await tx.query(
        "UPDATE parametre SET id_admin = $1 WHERE code_parametre = 'PLAFOND_COURONNES_CHASSE'",
        [adminId],
      );

      await expect(deleteUser(tx, adminId)).rejects.toMatchObject(RESTRICT_VIOLATION);
    });
  });
});

describe('answer of an attempt', () => {
  it('rejects deleting a multiple-choice option a player chose', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId, stepId } = await createParticipationAndStep(tx);
      const option = await one<{ id: string }>(
        tx,
        `INSERT INTO option_qcm (ordre, libelle, est_correcte, id_etape)
         VALUES (1, 'B', false, $1) RETURNING id_option AS id`,
        [stepId],
      );
      await tx.query(
        `INSERT INTO tentative (statut, id_participation, id_etape, id_option)
         VALUES ('INCORRECTE', $1, $2, $3)`,
        [participationId, stepId, option.id],
      );

      await expect(
        tx.query('DELETE FROM option_qcm WHERE id_option = $1', [option.id]),
      ).rejects.toMatchObject(RESTRICT_VIOLATION);
    });
  });
});

describe('data export', () => {
  it('rejects a second export while one is in progress', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.query('INSERT INTO demande_export (id_utilisateur) VALUES ($1)', [userId]);

      await expect(
        tx.query('INSERT INTO demande_export (id_utilisateur) VALUES ($1)', [userId]),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('accepts a new export once the previous one is available', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.query(
        "INSERT INTO demande_export (id_utilisateur, statut) VALUES ($1, 'DISPONIBLE')",
        [userId],
      );

      await tx.query('INSERT INTO demande_export (id_utilisateur) VALUES ($1)', [userId]);

      await expect(
        countRows(tx, 'FROM demande_export WHERE id_utilisateur = $1', [userId]),
      ).resolves.toBe(2);
    });
  });
});
