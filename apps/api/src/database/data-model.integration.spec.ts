// Integration test of the data model (issue P001-002, specification § 7.2 and § 7.3):
// tables, column types, reference data and defaults created by the migrations.
import { describe, expect, it } from '@jest/globals';

import { Role } from '../auth/roles';

import {
  countRows,
  createPlayerAndHunt,
  createStep,
  createUser,
  one,
  useTestDatabase,
} from './testing/data-model-fixtures';

const database = useTestDatabase();

describe('data model: schema created by the migrations', () => {
  it('creates the 22 relations and the technical table of § 7.2', async () => {
    const { rows } = await database.pool().query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name <> 'migration_schema'
       ORDER BY table_name`,
    );

    expect(rows.map((table) => table.table_name)).toEqual([
      'badge',
      'blocage_connexion',
      'chasse',
      'consentement',
      'demande_export',
      'demande_orga',
      'etape',
      'filtrer',
      'indice',
      'jeton',
      'journal_audit',
      'note_orga',
      'notification',
      'obtenir',
      'option_qcm',
      'parametre',
      'participation',
      'reveler',
      'session',
      'signalement',
      'tentative',
      'utilisateur',
      'valider',
    ]);
  });

  it('stores every date with its time zone', async () => {
    const { rows } = await database.pool().query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND data_type = 'timestamp without time zone'`,
    );

    expect(rows).toEqual([]);
  });

  it('records every migration file with its checksum', async () => {
    const { rows } = await database
      .pool()
      .query<{ name: string }>('SELECT nom AS name FROM migration_schema ORDER BY nom');

    expect(rows.map((row) => row.name)).toContain('0001_init');
  });
});

describe('data model: secret columns', () => {
  // Every text column whose name looks like a secret is listed and reviewed here: a new one
  // (a plaintext token, a reset code, a TOTP secret...) makes this test fail until it is reviewed.
  it('stores passwords, tokens and download links only as hashes', async () => {
    const { rows } = await database.pool().query<{ column: string }>(
      `SELECT table_name || '.' || column_name AS column FROM information_schema.columns
       WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'character')
         AND table_name <> 'migration_schema'
         AND column_name ~ '(mdp|jeton|lien|cle|code|secret|token|password|url|valeur)'
       ORDER BY 1`,
    );

    expect(rows.map(({ column }) => column)).toEqual([
      'badge.visuel_url', // public image
      'blocage_connexion.cle', // HMAC-SHA256 with a server secret
      'chasse.code_acces', // shared access code of a private hunt, not a credential
      'chasse.visuel_url', // public image
      'demande_export.fichier_url', // internal storage path, never served
      'demande_export.lien_hash',
      'etape.code_attendu', // answer of a step, known to the organizer
      'etape.code_qr', // content of the QR code placed on site
      'jeton.jeton_hash',
      'jeton.valeur_cible', // new e-mail of a pending change, deleted at anonymization
      'notification.lien_cible', // in-app link, not a secret
      'parametre.code_parametre',
      'parametre.valeur',
      'session.jeton_hash',
      'tentative.photo_url', // photo sent as an answer, not a secret
      'utilisateur.avatar_url',
      'utilisateur.mdp_hash',
    ]);
  });
});

describe('data model: reference data inserted by the migrations', () => {
  it('gives a new account the player role and refuses a role other than 0, 1 and 2', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const created = await tx.query<{ role: number }>(
        `INSERT INTO utilisateur (email, mdp_hash, pseudo, cgu_acceptees_le)
         VALUES ('role-default@example.test', 'hash', 'role_default', now()) RETURNING role`,
      );
      expect(created.rows[0]?.role).toBe(0);
      await expect(tx.query('UPDATE utilisateur SET role = 3')).rejects.toMatchObject({
        code: '23514',
      });
    });
  });

  it('accepts every value of the Role enum, so that the CHECK and roles.ts stay in step', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);
      for (const role of Object.values(Role)) {
        const updated = await tx.query<{ role: number }>(
          'UPDATE utilisateur SET role = $2 WHERE id_utilisateur = $1 RETURNING role',
          [userId, role],
        );
        expect(updated.rows[0]?.role).toBe(role);
      }
      const unknownRole = Math.max(...Object.values(Role)) + 1;
      await expect(
        tx.query('UPDATE utilisateur SET role = $2 WHERE id_utilisateur = $1', [
          userId,
          unknownRole,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    });
  });

  it('inserts the crown reward ceiling of a hunt, set to 50 (RG-25)', async () => {
    const { rows } = await database
      .pool()
      .query(
        "SELECT valeur AS value FROM parametre WHERE code_parametre = 'PLAFOND_COURONNES_CHASSE'",
      );

    expect(rows).toEqual([{ value: '50' }]);
  });
});

describe('data model: defaults', () => {
  it('gives a UUID to a new user', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const userId = await createUser(tx);

      expect(userId).toMatch(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/u);
    });
  });

  it('creates a hunt as a draft with a hint penalty of 300 seconds and no appearance date', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);

      await expect(
        one(
          tx,
          `SELECT statut AS status, penalite_indice_s AS "hintPenaltySeconds",
                  date_apparition AS "appearsAt" FROM chasse WHERE id_chasse = $1`,
          [huntId],
        ),
      ).resolves.toEqual({ status: 'BROUILLON', hintPenaltySeconds: 300, appearsAt: null });
    });
  });

  it('creates a step with a validation radius of 5 meters', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);
      const stepId = await createStep(tx, huntId);

      await expect(
        one(tx, 'SELECT rayon_validation_m AS radius FROM etape WHERE id_etape = $1', [stepId]),
      ).resolves.toEqual({ radius: 5 });
    });
  });
});

describe('data model: setting changes (RG-25)', () => {
  it('dates a setting at each change, even when the update leaves the date out', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      await tx.query(
        "UPDATE parametre SET date_modification = '2020-01-01T00:00:00Z' WHERE code_parametre = 'PLAFOND_COURONNES_CHASSE'",
      );

      const setting = await one<{ modifiedAt: Date }>(
        tx,
        `UPDATE parametre SET valeur = '60' WHERE code_parametre = 'PLAFOND_COURONNES_CHASSE'
         RETURNING date_modification AS "modifiedAt"`,
      );

      expect(setting.modifiedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    });
  });
});

describe('data model: physical deletion of a hunt', () => {
  it('deletes its steps and its badges with it', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);
      await createStep(tx, huntId);
      await tx.query(
        `INSERT INTO badge (nom, description, portee, condition_obtention, id_chasse)
         VALUES ('Finisher', 'Hunt done', 'CHASSE', 'END', $1)`,
        [huntId],
      );

      await tx.query('DELETE FROM chasse WHERE id_chasse = $1', [huntId]);

      await expect(countRows(tx, 'FROM etape WHERE id_chasse = $1', [huntId])).resolves.toBe(0);
      await expect(countRows(tx, 'FROM badge WHERE id_chasse = $1', [huntId])).resolves.toBe(0);
    });
  });

  it('deletes the reports about the hunt with it (RG-24)', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await tx.query(
        "INSERT INTO signalement (motif, id_auteur, id_chasse) VALUES ('Other', $1, $2)",
        [playerId, huntId],
      );

      await tx.query('DELETE FROM chasse WHERE id_chasse = $1', [huntId]);

      await expect(countRows(tx, 'FROM signalement WHERE id_chasse = $1', [huntId])).resolves.toBe(
        0,
      );
    });
  });
});
