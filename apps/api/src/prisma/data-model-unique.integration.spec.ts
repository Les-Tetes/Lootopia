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
  UNIQUE_VIOLATION,
  useTestDatabase,
} from './testing/data-model-fixtures';

const database = useTestDatabase();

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
      const userId = await createUser(tx);
      const session = { tokenHash: 'same-hash', userAgent: 'jest', expiresAt: new Date(), userId };
      await tx.session.create({ data: session });

      await expect(tx.session.create({ data: session })).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('reject a duplicate token hash', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      const token = {
        type: 'REINITIALISATION_MDP',
        tokenHash: 'same-hash',
        expiresAt: new Date(),
        userId,
      };
      await tx.token.create({ data: token });

      await expect(tx.token.create({ data: token })).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('reject a duplicate data export link hash', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.dataExport.create({ data: { linkHash: 'same-hash', userId } });

      await expect(
        tx.dataExport.create({ data: { linkHash: 'same-hash', userId } }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('reject the same role given twice to a user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      await tx.userRole.create({ data: { userId, roleCode: 'JOUEUR' } });

      await expect(
        tx.userRole.create({ data: { userId, roleCode: 'JOUEUR' } }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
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
      const entry = { huntId, userId: playerId, listType: 'AUTORISE' };
      await tx.accessListEntry.create({ data: entry });

      await expect(tx.accessListEntry.create({ data: entry })).rejects.toMatchObject(
        UNIQUE_VIOLATION,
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
      const validation = { participationId, stepId, validatedAt: new Date(), mode: 'POSITION' };
      await tx.stepValidation.create({ data: validation });

      await expect(tx.stepValidation.create({ data: validation })).rejects.toMatchObject(
        UNIQUE_VIOLATION,
      );
    });
  });

  it('reject a hint revealed twice by a participation', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId, stepId } = await createParticipationAndStep(tx);
      const hint = await tx.hint.create({
        data: { order: 1, type: 'TEXTE', content: 'Look up', stepId },
      });
      const reveal = { participationId, hintId: hint.id, penaltySeconds: 300 };
      await tx.hintReveal.create({ data: reveal });

      await expect(tx.hintReveal.create({ data: reveal })).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });

  it('reject a badge obtained twice by a user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      const badge = await tx.badge.create({
        data: {
          name: 'Explorer',
          description: 'First hunt',
          scope: 'GLOBALE',
          condition: 'FIRST_HUNT',
        },
      });
      await tx.userBadge.create({ data: { userId, badgeId: badge.id } });

      await expect(
        tx.userBadge.create({ data: { userId, badgeId: badge.id } }),
      ).rejects.toMatchObject(UNIQUE_VIOLATION);
    });
  });
});
