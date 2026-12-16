// Integration test of the report constraints written in the migration SQL (RG-24):
// exactly one target, and one OPEN report per (author, hunt) and per (author, reported user).
import { describe, expect, it } from '@jest/globals';

import {
  createPlayerAndHunt,
  createUser,
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

import type { Prisma } from '../generated/prisma/client';
import type { Transaction } from './testing/data-model-fixtures';

const database = useTestDatabase();

function report(
  authorId: string,
  target: Pick<Prisma.ReportUncheckedCreateInput, 'huntId' | 'reportedUserId' | 'status'>,
): Prisma.ReportUncheckedCreateInput {
  return { reason: 'Other', authorId, ...target };
}

// An open report of a user about another user.
async function openReportOnUser(
  tx: Transaction,
): Promise<{ authorId: string; reportedUserId: string }> {
  const authorId = await createUser(tx);
  const reportedUserId = await createUser(tx);
  await tx.report.create({ data: report(authorId, { reportedUserId }) });
  return { authorId, reportedUserId };
}

describe('report target (RG-24)', () => {
  it('rejects a report without a target', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const authorId = await createUser(tx);

      await expect(tx.report.create({ data: report(authorId, {}) })).rejects.toThrow(
        /signalement_une_seule_cible/u,
      );
    });
  });

  it('rejects a report targeting both a hunt and a user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      const reportedUserId = await createUser(tx);

      await expect(
        tx.report.create({ data: report(playerId, { huntId, reportedUserId }) }),
      ).rejects.toThrow(/signalement_une_seule_cible/u);
    });
  });

  it('opens a report on a hunt by default', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);

      const created = await tx.report.create({ data: report(playerId, { huntId }) });

      expect(created.status).toBe('OPEN');
    });
  });
});

describe('one open report per author and target (RG-24)', () => {
  it('rejects a second open report of the same author on the same hunt', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await tx.report.create({ data: report(playerId, { huntId }) });

      await expect(tx.report.create({ data: report(playerId, { huntId }) })).rejects.toMatchObject(
        UNIQUE_VIOLATION,
      );
    });
  });

  it('rejects a second open report of the same author on the same user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { authorId, reportedUserId } = await openReportOnUser(tx);

      await expect(
        tx.report.create({ data: report(authorId, { reportedUserId }) }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('accepts a new open report once the previous one is processed', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await tx.report.create({ data: report(playerId, { huntId, status: 'PROCESSED' }) });

      const created = await tx.report.create({ data: report(playerId, { huntId }) });

      expect(created.status).toBe('OPEN');
    });
  });
});

describe('deletion of the target of a report (RG-24)', () => {
  it('deletes the reports about a user with the account', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { reportedUserId } = await openReportOnUser(tx);

      await tx.user.delete({ where: { id: reportedUserId } });

      await expect(tx.report.count({ where: { reportedUserId } })).resolves.toBe(0);
    });
  });
});

describe('report author (RG-24)', () => {
  it('rejects a user reporting their own account', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const authorId = await createUser(tx);

      await expect(
        tx.report.create({ data: report(authorId, { reportedUserId: authorId }) }),
      ).rejects.toThrow(/signalement_pas_auto_signalement/u);
    });
  });
});
