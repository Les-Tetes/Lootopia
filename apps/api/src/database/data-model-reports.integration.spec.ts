// Integration test of the report constraints written in the migration SQL (RG-24):
// exactly one target, and one OPEN report per (author, hunt) and per (author, reported user).
import { describe, expect, it } from '@jest/globals';

import {
  countRows,
  createPlayerAndHunt,
  createUser,
  one,
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

import type { Transaction } from './testing/data-model-fixtures';

const database = useTestDatabase();

interface ReportTarget {
  huntId?: string;
  reportedUserId?: string;
  status?: 'OUVERT' | 'TRAITE';
}

// Inserts a report of the author ('Other' reason) and returns its status.
async function report(tx: Transaction, authorId: string, target: ReportTarget): Promise<string> {
  const created = await one<{ status: string }>(
    tx,
    `INSERT INTO signalement (motif, id_auteur, id_chasse, id_utilisateur_signale, statut)
     VALUES ('Other', $1, $2, $3, COALESCE($4::statut_signalement, 'OUVERT')) RETURNING statut AS status`,
    [authorId, target.huntId ?? null, target.reportedUserId ?? null, target.status ?? null],
  );
  return created.status;
}

// An open report of a user about another user.
async function openReportOnUser(
  tx: Transaction,
): Promise<{ authorId: string; reportedUserId: string }> {
  const authorId = await createUser(tx);
  const reportedUserId = await createUser(tx);
  await report(tx, authorId, { reportedUserId });
  return { authorId, reportedUserId };
}

describe('report target (RG-24)', () => {
  it('rejects a report without a target', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const authorId = await createUser(tx);

      await expect(report(tx, authorId, {})).rejects.toThrow(/signalement_une_seule_cible/u);
    });
  });

  it('rejects a report targeting both a hunt and a user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      const reportedUserId = await createUser(tx);

      await expect(report(tx, playerId, { huntId, reportedUserId })).rejects.toThrow(
        /signalement_une_seule_cible/u,
      );
    });
  });

  it('opens a report on a hunt by default', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);

      await expect(
        one(
          tx,
          "INSERT INTO signalement (motif, id_auteur, id_chasse) VALUES ('Other', $1, $2) RETURNING statut AS status",
          [playerId, huntId],
        ),
      ).resolves.toEqual({ status: 'OUVERT' });
    });
  });
});

describe('one open report per author and target (RG-24)', () => {
  it('rejects a second open report of the same author on the same hunt', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await report(tx, playerId, { huntId });

      await expect(report(tx, playerId, { huntId })).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('rejects a second open report of the same author on the same user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { authorId, reportedUserId } = await openReportOnUser(tx);

      await expect(report(tx, authorId, { reportedUserId })).rejects.toMatchObject(
        UNIQUE_VIOLATION,
      );
    });
  });

  it('accepts a new open report once the previous one is processed', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await report(tx, playerId, { huntId, status: 'TRAITE' });

      await expect(report(tx, playerId, { huntId })).resolves.toBe('OUVERT');
    });
  });
});

describe('deletion of the target of a report (RG-24)', () => {
  it('deletes the reports about a user with the account', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { reportedUserId } = await openReportOnUser(tx);

      await tx.query('DELETE FROM utilisateur WHERE id_utilisateur = $1', [reportedUserId]);

      await expect(
        countRows(tx, 'FROM signalement WHERE id_utilisateur_signale = $1', [reportedUserId]),
      ).resolves.toBe(0);
    });
  });
});

describe('report author (RG-24)', () => {
  it('rejects a user reporting their own account', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const authorId = await createUser(tx);

      await expect(report(tx, authorId, { reportedUserId: authorId })).rejects.toThrow(
        /signalement_pas_auto_signalement/u,
      );
    });
  });
});
