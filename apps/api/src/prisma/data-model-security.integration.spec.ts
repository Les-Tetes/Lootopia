// Integration test of the security constraints: append-only histories, kept evidence,
// one export in progress (§ 8.7, RG-13, CU6.2 of the specification).
import { describe, expect, it } from '@jest/globals';

import {
  createParticipationAndStep,
  createPlayerAndHunt,
  createUser,
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

import type { Transaction } from './testing/data-model-fixtures';

const database = useTestDatabase();

// Prisma error code of a foreign key rejecting a deletion (ON DELETE RESTRICT).
const FOREIGN_KEY_VIOLATION = { code: 'P2003' };

async function createAuditEntry(tx: Transaction): Promise<string> {
  const entry = await tx.auditLog.create({
    data: {
      actionType: 'BAN',
      targetType: 'USER',
      targetId: 'some-user',
      reason: 'Spam',
      actorId: await createUser(tx),
    },
  });
  return entry.id;
}

describe('consent history', () => {
  it('dates a consent at insertion, even when the application sends an older date', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const consent = await tx.consent.create({
        data: {
          type: 'NOTIFICATIONS_EMAIL',
          granted: true,
          consentedAt: new Date('2020-01-01T00:00:00Z'),
          userId: await createUser(tx),
        },
      });

      expect(consent.consentedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    });
  });

  it('rejects emptying the consent table', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expect(tx.$executeRaw`TRUNCATE "consentement"`).rejects.toThrow(/append-only/u);
    });
  });
});

describe('audit log', () => {
  it('rejects rewriting an entry', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const entryId = await createAuditEntry(tx);

      await expect(
        tx.auditLog.update({ where: { id: entryId }, data: { reason: 'Changed' } }),
      ).rejects.toThrow(/append-only/u);
    });
  });

  it('lets an entry be deleted by the purge', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const entryId = await createAuditEntry(tx);

      await tx.auditLog.delete({ where: { id: entryId } });

      await expect(tx.auditLog.count({ where: { id: entryId } })).resolves.toBe(0);
    });
  });

  it('rejects emptying the audit log', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expect(tx.$executeRaw`TRUNCATE "journal_audit"`).rejects.toThrow(/append-only/u);
    });
  });
});

describe('administrator of a processed item', () => {
  it('rejects deleting the administrator who processed a report', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      const adminId = await createUser(tx);
      await tx.report.create({
        data: { reason: 'Other', status: 'PROCESSED', authorId: playerId, huntId, adminId },
      });

      await expect(tx.user.delete({ where: { id: adminId } })).rejects.toMatchObject(
        FOREIGN_KEY_VIOLATION,
      );
    });
  });

  it('rejects deleting the administrator who approved an organizer request', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const adminId = await createUser(tx);
      await tx.organizerRequest.create({
        data: {
          motivation: 'I organize hunts',
          status: 'APPROVED',
          requesterId: await createUser(tx),
          adminId,
        },
      });

      await expect(tx.user.delete({ where: { id: adminId } })).rejects.toMatchObject(
        FOREIGN_KEY_VIOLATION,
      );
    });
  });

  it('rejects deleting the administrator who last changed a setting', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const adminId = await createUser(tx);
      await tx.setting.update({ where: { code: 'PLAFOND_COURONNES_CHASSE' }, data: { adminId } });

      await expect(tx.user.delete({ where: { id: adminId } })).rejects.toMatchObject(
        FOREIGN_KEY_VIOLATION,
      );
    });
  });
});

describe('answer of an attempt', () => {
  it('rejects deleting a multiple-choice option a player chose', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId, stepId } = await createParticipationAndStep(tx);
      const option = await tx.choiceOption.create({
        data: { order: 1, label: 'B', isCorrect: false, stepId },
      });
      await tx.attempt.create({
        data: { status: 'INCORRECT', participationId, stepId, optionId: option.id },
      });

      await expect(tx.choiceOption.delete({ where: { id: option.id } })).rejects.toMatchObject(
        FOREIGN_KEY_VIOLATION,
      );
    });
  });
});

describe('data export', () => {
  it('rejects a second export while one is in progress', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.dataExport.create({ data: { userId } });

      await expect(tx.dataExport.create({ data: { userId } })).rejects.toMatchObject(
        UNIQUE_VIOLATION,
      );
    });
  });

  it('accepts a new export once the previous one is available', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.dataExport.create({ data: { userId, status: 'AVAILABLE' } });

      await tx.dataExport.create({ data: { userId } });

      await expect(tx.dataExport.count({ where: { userId } })).resolves.toBe(2);
    });
  });
});
