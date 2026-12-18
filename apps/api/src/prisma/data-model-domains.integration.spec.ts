// Integration test of the CHECK constraints on the numeric domains (specification § 7.2).
import { describe, expect, it } from '@jest/globals';

import {
  createParticipationAndStep,
  createPlayerAndHunt,
  createUser,
  useTestDatabase,
} from './testing/data-model-fixtures';

const database = useTestDatabase();

describe('numeric domains', () => {
  it('rejects a negative crown balance', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      await expect(
        tx.user.update({ where: { id: userId }, data: { crownBalance: -1 } }),
      ).rejects.toThrow(/utilisateur_solde_couronnes_positif/u);
    });
  });

  it('rejects a hunt with a negative reward or a zero capacity', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        tx.hunt.update({ where: { id: huntId }, data: { rewardCrowns: -1 } }),
      ).rejects.toThrow(/chasse_valeurs_positives/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        tx.hunt.update({ where: { id: huntId }, data: { maxPlaces: 0 } }),
      ).rejects.toThrow(/chasse_valeurs_positives/u);
    });
  });

  it('rejects a start zone outside the WGS 84 range', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        tx.hunt.update({ where: { id: huntId }, data: { startZoneLatitude: 91 } }),
      ).rejects.toThrow(/chasse_zone_depart_coordonnees/u);
    });
  });
});

describe('numeric domains of the game', () => {
  it('rejects a step with a latitude out of range or a zero validation radius', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { stepId } = await createParticipationAndStep(tx);

      await expect(
        tx.step.update({ where: { id: stepId }, data: { latitude: 200 } }),
      ).rejects.toThrow(/etape_coordonnees/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const { stepId } = await createParticipationAndStep(tx);

      await expect(
        tx.step.update({ where: { id: stepId }, data: { validationRadiusM: 0 } }),
      ).rejects.toThrow(/etape_valeurs_positives/u);
    });
  });

  it('rejects a negative score and an arrival rank below 1', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId } = await createParticipationAndStep(tx);

      await expect(
        tx.participation.update({ where: { id: participationId }, data: { score: -1 } }),
      ).rejects.toThrow(/participation_valeurs_positives/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId } = await createParticipationAndStep(tx);

      await expect(
        tx.participation.update({ where: { id: participationId }, data: { arrivalRank: 0 } }),
      ).rejects.toThrow(/participation_valeurs_positives/u);
    });
  });

  it('rejects an e-mail longer than 254 characters', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expect(createUser(tx, `${'a'.repeat(250)}@example.test`)).rejects.toThrow();
    });
  });
});
