// Integration test of the personal data constraints (RG-03, RG-05, § 8.7 of the specification).
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import {
  createParticipation,
  createParticipationAndStep,
  createPlayerAndHunt,
  createUser,
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

import type { Transaction } from './testing/data-model-fixtures';

const database = useTestDatabase();

const ANONYMIZED_FIELDS = {
  accountStatus: 'ANONYMIZED',
  email: null,
  passwordHash: null,
  nickname: null,
  avatarUrl: null,
} as const;

async function createConsent(tx: Transaction): Promise<string> {
  const consent = await tx.consent.create({
    data: { type: 'NOTIFICATIONS_EMAIL', granted: true, userId: await createUser(tx) },
  });
  return consent.id;
}

// A validation in Position mode, with both coordinates; returns its key.
async function createPositionValidation(
  tx: Transaction,
): Promise<{ participationId_stepId: { participationId: string; stepId: string } }> {
  const { participationId, stepId } = await createParticipationAndStep(tx);
  await tx.stepValidation.create({
    data: {
      participationId,
      stepId,
      validatedAt: new Date(),
      latitude: 48.85,
      longitude: 2.35,
      mode: 'POSITION',
    },
  });
  return { participationId_stepId: { participationId, stepId } };
}

describe('user personal data', () => {
  it('rejects a nickname already used with another case', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const firstId = await createUser(tx);
      const secondId = await createUser(tx);
      await tx.user.update({ where: { id: firstId }, data: { nickname: 'Alice' } });

      await expect(
        tx.user.update({ where: { id: secondId }, data: { nickname: 'alice' } }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('rejects an active account without a nickname', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      await expect(
        tx.user.update({ where: { id: userId }, data: { nickname: null } }),
      ).rejects.toThrow(/utilisateur_donnees_nominatives/u);
    });
  });

  it('sets the last login date at signup', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { lastLoginAt: true },
      });

      expect(user.lastLoginAt).toBeInstanceOf(Date);
    });
  });

  it('accepts a session without a user agent', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      const session = await tx.session.create({
        data: { tokenHash: 'hash', expiresAt: new Date(), userId },
      });

      expect(session.userAgent).toBeNull();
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

      await tx.user.update({ where: { id: playerId }, data: ANONYMIZED_FIELDS });
      await tx.user.update({ where: { id: otherPlayerId }, data: ANONYMIZED_FIELDS });

      await expect(tx.participation.count({ where: { huntId } })).resolves.toBe(2);
    });
  });

  it('rejects an anonymized account that keeps its e-mail', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const email = `kept-${randomUUID()}@example.test`;
      const userId = await createUser(tx, email);

      await expect(
        tx.user.update({ where: { id: userId }, data: { ...ANONYMIZED_FIELDS, email } }),
      ).rejects.toThrow(/utilisateur_donnees_nominatives/u);
    });
  });

  it('rejects an anonymized account that keeps its avatar', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.user.update({ where: { id: userId }, data: { avatarUrl: 'avatars/player.png' } });

      await expect(
        tx.user.update({
          where: { id: userId },
          data: { accountStatus: 'ANONYMIZED', email: null, passwordHash: null, nickname: null },
        }),
      ).rejects.toThrow(/utilisateur_donnees_nominatives/u);
    });
  });

  it('keeps the sanction of a banned account when it is anonymized', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      const suspensionEndsAt = new Date('2027-01-31T00:00:00.000Z');
      await tx.user.update({
        where: { id: userId },
        data: { accountStatus: 'BANNED', sanctionReason: 'Cheating', suspensionEndsAt },
      });

      const anonymized = await tx.user.update({ where: { id: userId }, data: ANONYMIZED_FIELDS });

      expect(anonymized).toMatchObject({ sanctionReason: 'Cheating', suspensionEndsAt });
    });
  });

  it('deletes the notes an organizer wrote with their user row, not the player', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const organizerId = await createUser(tx);
      const playerId = await createUser(tx);
      await tx.organizerNote.create({
        data: { content: 'Fast player', authorId: organizerId, playerId },
      });

      await tx.user.delete({ where: { id: organizerId } });

      await expect(tx.organizerNote.count({ where: { playerId } })).resolves.toBe(0);
      await expect(tx.user.count({ where: { id: playerId } })).resolves.toBe(1);
    });
  });
});

describe('location data', () => {
  it('rejects a granted GPS consent without its date', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId } = await createParticipationAndStep(tx);

      await expect(
        tx.participation.update({ where: { id: participationId }, data: { gpsConsent: true } }),
      ).rejects.toThrow(/participation_consentement_gps_date/u);
    });
  });

  it('rejects erasing only the latitude of a validation, accepts erasing both coordinates', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const where = await createPositionValidation(tx);

      await expect(tx.stepValidation.update({ where, data: { latitude: null } })).rejects.toThrow(
        /valider_coordonnees_completes/u,
      );
    });
    await database.inRolledBackTransaction(async (tx) => {
      const where = await createPositionValidation(tx);

      const erased = await tx.stepValidation.update({
        where,
        data: { latitude: null, longitude: null },
      });

      expect(erased).toMatchObject({ latitude: null, longitude: null });
    });
  });
});

describe('consent history', () => {
  it('rejects rewriting a consent', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const consentId = await createConsent(tx);

      await expect(
        tx.consent.update({ where: { id: consentId }, data: { granted: false } }),
      ).rejects.toThrow(/append-only/u);
    });
  });

  it('lets a consent be deleted with the account data', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const consentId = await createConsent(tx);

      await tx.consent.delete({ where: { id: consentId } });

      await expect(tx.consent.count({ where: { id: consentId } })).resolves.toBe(0);
    });
  });
});
