// Integration test of the closed lists of codes (issue P001-082, migration 0005): a code outside the
// list of the specification is refused by a CHECK constraint; each listed code passes it.
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import { useTestDatabase } from './testing/data-model-fixtures';

const database = useTestDatabase();

const CHECK_VIOLATION = '23514';

interface CodedColumn {
  constraint: string;
  codes: string[];
  // Inserts a row whose coded column is $1; the other required columns get placeholder values.
  // CHECK constraints run before the foreign keys, so the unknown ids do not hide the result.
  insert: string;
}

const ID = `'${randomUUID()}'`;

const CODED_COLUMNS: CodedColumn[] = [
  {
    constraint: 'chasse_visibilite_code',
    codes: ['PUBLIQUE', 'PRIVEE'],
    insert: `INSERT INTO chasse (titre, thematique, visibilite, type_acces, id_organisateur)
             VALUES ('Hunt', 'history', $1, 'LIBRE', ${ID})`,
  },
  {
    constraint: 'chasse_type_acces_code',
    codes: ['LIBRE', 'SUR_VALIDATION'],
    insert: `INSERT INTO chasse (titre, thematique, visibilite, type_acces, id_organisateur)
             VALUES ('Hunt', 'history', 'PUBLIQUE', $1, ${ID})`,
  },
  {
    constraint: 'etape_mode_validation_code',
    codes: ['POSITION', 'CODE', 'REPONSE'],
    insert: `INSERT INTO etape (ordre, titre, latitude, longitude, mode_validation, id_chasse)
             VALUES (1, 'Step', 48.85, 2.35, $1, ${ID})`,
  },
  {
    constraint: 'etape_type_reponse_code',
    codes: ['TEXTE', 'QCM', 'PHOTO'],
    insert: `INSERT INTO etape (ordre, titre, latitude, longitude, mode_validation, type_reponse, id_chasse)
             VALUES (1, 'Step', 48.85, 2.35, 'REPONSE', $1, ${ID})`,
  },
  {
    constraint: 'valider_mode_code',
    codes: ['POSITION', 'CODE', 'REPONSE'],
    insert: `INSERT INTO valider (id_participation, id_etape, date_validation, mode)
             VALUES (${ID}, ${ID}, now(), $1)`,
  },
  {
    constraint: 'indice_type_code',
    codes: ['TEXTE', 'IMAGE', 'ZONE'],
    insert: `INSERT INTO indice (ordre, type, contenu, id_etape) VALUES (1, $1, 'Hint', ${ID})`,
  },
  {
    constraint: 'filtrer_type_liste_code',
    codes: ['AUTORISE', 'BLOQUE'],
    insert: `INSERT INTO filtrer (id_chasse, id_utilisateur, type_liste) VALUES (${ID}, ${ID}, $1)`,
  },
  {
    constraint: 'badge_portee_code',
    codes: ['GLOBALE', 'CHASSE'],
    insert: `INSERT INTO badge (nom, description, portee, condition_obtention)
             VALUES ('Badge', 'Badge', $1, 'END')`,
  },
  {
    constraint: 'consentement_type_code',
    codes: ['GEOLOCALISATION', 'NOTIFICATIONS_EMAIL'],
    insert: `INSERT INTO consentement (type, accorde, id_utilisateur) VALUES ($1, true, ${ID})`,
  },
  {
    constraint: 'jeton_type_code',
    codes: ['REINITIALISATION_MDP', 'CHANGEMENT_EMAIL'],
    insert: `INSERT INTO jeton (type, jeton_hash, date_expiration, id_utilisateur)
             VALUES ($1, 'hash', now(), ${ID})`,
  },
];

const ACCEPTED = CODED_COLUMNS.flatMap(({ constraint, codes, insert }) =>
  codes.map((code) => ({ constraint, code, insert })),
);

describe('data model: closed lists of codes', () => {
  it.each(CODED_COLUMNS)(
    '$constraint refuses a code outside the list',
    async ({ constraint, insert }) => {
      await database.inRolledBackTransaction(async (tx) => {
        await expect(tx.query(insert, ['UNKNOWN'])).rejects.toMatchObject({
          code: CHECK_VIOLATION,
          constraint,
        });
      });
    },
  );

  it.each(ACCEPTED)('$constraint accepts $code', async ({ code, insert }) => {
    await database.inRolledBackTransaction(async (tx) => {
      // Success, or a foreign key error for the placeholder ids: anything but the CHECK constraint.
      let errorCode = 'none';
      try {
        await tx.query(insert, [code]);
      } catch (error: unknown) {
        errorCode = String((error as { code?: unknown }).code);
      }

      expect(errorCode).not.toBe(CHECK_VIOLATION);
    });
  });
});
