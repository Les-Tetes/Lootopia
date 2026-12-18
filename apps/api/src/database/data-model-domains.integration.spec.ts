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
        tx.query('UPDATE utilisateur SET solde_couronnes = -1 WHERE id_utilisateur = $1', [userId]),
      ).rejects.toThrow(/utilisateur_solde_couronnes_positif/u);
    });
  });

  it('rejects a hunt with a negative reward or a zero capacity', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        tx.query('UPDATE chasse SET recompense_couronnes = -1 WHERE id_chasse = $1', [huntId]),
      ).rejects.toThrow(/chasse_valeurs_positives/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        tx.query('UPDATE chasse SET nb_places_max = 0 WHERE id_chasse = $1', [huntId]),
      ).rejects.toThrow(/chasse_valeurs_positives/u);
    });
  });

  it('rejects a start zone outside the WGS 84 range', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        tx.query('UPDATE chasse SET zone_depart_latitude = 91 WHERE id_chasse = $1', [huntId]),
      ).rejects.toThrow(/chasse_zone_depart_coordonnees/u);
    });
  });
});

describe('numeric domains of the game', () => {
  it('rejects a step with a latitude out of range or a zero validation radius', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { stepId } = await createParticipationAndStep(tx);

      await expect(
        tx.query('UPDATE etape SET latitude = 200 WHERE id_etape = $1', [stepId]),
      ).rejects.toThrow(/etape_coordonnees/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const { stepId } = await createParticipationAndStep(tx);

      await expect(
        tx.query('UPDATE etape SET rayon_validation_m = 0 WHERE id_etape = $1', [stepId]),
      ).rejects.toThrow(/etape_valeurs_positives/u);
    });
  });

  it('rejects a negative score and an arrival rank below 1', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId } = await createParticipationAndStep(tx);

      await expect(
        tx.query('UPDATE participation SET score = -1 WHERE id_participation = $1', [
          participationId,
        ]),
      ).rejects.toThrow(/participation_valeurs_positives/u);
    });
    await database.inRolledBackTransaction(async (tx) => {
      const { participationId } = await createParticipationAndStep(tx);

      await expect(
        tx.query('UPDATE participation SET rang_arrivee = 0 WHERE id_participation = $1', [
          participationId,
        ]),
      ).rejects.toThrow(/participation_valeurs_positives/u);
    });
  });

  it('rejects an e-mail longer than 254 characters', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await expect(createUser(tx, `${'a'.repeat(250)}@example.test`)).rejects.toThrow();
    });
  });
});
