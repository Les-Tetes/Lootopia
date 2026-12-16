// Integration test of the data model (issue P001-002, specification § 7.2 and § 7.3):
// tables, column types, reference data and defaults created by the migrations.
import { describe, expect, it } from '@jest/globals';

import {
  createPlayerAndHunt,
  createStep,
  createUser,
  useTestDatabase,
} from './testing/data-model-fixtures';

const database = useTestDatabase();

describe('data model: schema created by the migrations', () => {
  it('creates the 25 tables of § 7.2 and drops the technical table version_schema', async () => {
    const tables = await database.client().$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'
      ORDER BY table_name`;

    expect(tables.map((table) => table.table_name)).toEqual([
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
      'posseder',
      'reveler',
      'role',
      'session',
      'signalement',
      'tentative',
      'utilisateur',
      'valider',
    ]);
  });

  it('stores every date with its time zone', async () => {
    const columns = await database.client().$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type = 'timestamp without time zone'`;

    expect(columns).toEqual([]);
  });
});

describe('data model: secret columns', () => {
  // Every text column whose name looks like a secret is listed and reviewed here: a new one
  // (a plaintext token, a reset code, a TOTP secret...) makes this test fail until it is reviewed.
  it('stores passwords, tokens and download links only as hashes', async () => {
    const columns = await database.client().$queryRaw<{ column: string }[]>`
      SELECT table_name || '.' || column_name AS column FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type IN ('text', 'character varying')
        AND column_name ~ '(mdp|jeton|lien|cle|code|secret|token|password|url|valeur)'
      ORDER BY 1`;

    expect(columns.map(({ column }) => column)).toEqual([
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
      'posseder.code_role',
      'role.code_role',
      'session.jeton_hash',
      'tentative.photo_url', // photo sent as an answer, not a secret
      'utilisateur.avatar_url',
      'utilisateur.mdp_hash',
    ]);
  });
});

describe('data model: reference data inserted by the migrations', () => {
  it('inserts the three roles', async () => {
    const roles = await database.client().role.findMany({ orderBy: { code: 'asc' } });

    expect(roles).toEqual([
      { code: 'ADMINISTRATEUR', label: 'Administrateur' },
      { code: 'JOUEUR', label: 'Joueur' },
      { code: 'ORGANISATEUR', label: 'Organisateur' },
    ]);
  });

  it('inserts the crown reward ceiling of a hunt, set to 50 (RG-25)', async () => {
    const setting = await database
      .client()
      .setting.findUnique({ where: { code: 'PLAFOND_COURONNES_CHASSE' } });

    expect(setting?.value).toBe('50');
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

      await expect(tx.hunt.findUniqueOrThrow({ where: { id: huntId } })).resolves.toMatchObject({
        status: 'DRAFT',
        hintPenaltySeconds: 300,
        appearsAt: null,
      });
    });
  });

  it('creates a step with a validation radius of 5 meters', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);
      const stepId = await createStep(tx, huntId);

      await expect(tx.step.findUniqueOrThrow({ where: { id: stepId } })).resolves.toMatchObject({
        validationRadiusM: 5,
      });
    });
  });
});

describe('data model: physical deletion of a hunt', () => {
  it('deletes its steps and its badges with it', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { huntId } = await createPlayerAndHunt(tx);
      await createStep(tx, huntId);
      await tx.badge.create({
        data: {
          name: 'Finisher',
          description: 'Hunt done',
          scope: 'CHASSE',
          condition: 'END',
          huntId,
        },
      });

      await tx.hunt.delete({ where: { id: huntId } });

      await expect(tx.step.count({ where: { huntId } })).resolves.toBe(0);
      await expect(tx.badge.count({ where: { huntId } })).resolves.toBe(0);
    });
  });

  it('deletes the reports about the hunt with it (RG-24)', async () => {
    await database.inRolledBackTransaction(async (tx) => {
      const { playerId, huntId } = await createPlayerAndHunt(tx);
      await tx.report.create({ data: { reason: 'Other', authorId: playerId, huntId } });

      await tx.hunt.delete({ where: { id: huntId } });

      await expect(tx.report.count({ where: { huntId } })).resolves.toBe(0);
    });
  });
});
