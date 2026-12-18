/*
Queries of the profile (CU6.1). Tables and columns stay in French (cahier § 7.2); the aliases give the
English names of the code (§ 7.7). Every value is a parameter. The password hash is never read here.
*/
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

import { fileIdOf } from './avatar-url';

// Codes of consentement.type (check consentement_type_code).
const GEOLOCATION = 'GEOLOCALISATION';
const NOTIFICATIONS_EMAIL = 'NOTIFICATIONS_EMAIL';

export interface ConsentChoices {
  geolocation?: boolean;
  notificationsEmail?: boolean;
}

export interface ConsentState {
  granted: boolean;
  // Date of the last change, null when the user never chose (not granted: opt-in, RG-05).
  changedAt: Date | null;
}

export interface Profile {
  id: string;
  email: string;
  nickname: string;
  // Id of the avatar file (GET /files/{id}), read from utilisateur.avatar_url.
  avatarFileId: string | null;
  crownBalance: number;
  createdAt: Date;
  consents: { geolocation: ConsentState; notificationsEmail: ConsentState };
}

interface ProfileRow {
  id: string;
  email: string;
  nickname: string;
  avatarUrl: string | null;
  crownBalance: number;
  createdAt: Date;
  geolocationGranted: boolean | null;
  geolocationChangedAt: Date | null;
  notificationsEmailGranted: boolean | null;
  notificationsEmailChangedAt: Date | null;
}

// The current consent of one type is the last row of its history (append-only table).
function lastConsent(type: string, alias: string): string {
  return `LEFT JOIN LATERAL (
         SELECT accorde, date_consentement FROM consentement
         WHERE id_utilisateur = u.id_utilisateur AND type = '${type}'
         ORDER BY date_consentement DESC LIMIT 1
       ) ${alias} ON true`;
}

const PROFILE_QUERY = `
  SELECT u.id_utilisateur AS "id", u.email, u.pseudo AS "nickname", u.avatar_url AS "avatarUrl",
         u.solde_couronnes AS "crownBalance", u.date_creation AS "createdAt",
         g.accorde AS "geolocationGranted", g.date_consentement AS "geolocationChangedAt",
         n.accorde AS "notificationsEmailGranted", n.date_consentement AS "notificationsEmailChangedAt"
  FROM utilisateur u
  ${lastConsent(GEOLOCATION, 'g')}
  ${lastConsent(NOTIFICATIONS_EMAIL, 'n')}
  WHERE u.id_utilisateur = $1 AND u.statut_compte <> 'ANONYMISE'`;

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    avatarFileId: fileIdOf(row.avatarUrl),
    crownBalance: row.crownBalance,
    createdAt: row.createdAt,
    consents: {
      geolocation: {
        granted: row.geolocationGranted ?? false,
        changedAt: row.geolocationChangedAt,
      },
      notificationsEmail: {
        granted: row.notificationsEmailGranted ?? false,
        changedAt: row.notificationsEmailChangedAt,
      },
    },
  };
}

@Injectable()
export class ProfileRepository {
  public constructor(private readonly database: DatabaseService) {}

  // By primary key; the last consent of each type through consentement_id_utilisateur_type_date_idx.
  public async findProfile(userId: string): Promise<Profile | undefined> {
    const [row] = await this.database.query<ProfileRow>(PROFILE_QUERY, [userId]);
    return row === undefined ? undefined : toProfile(row);
  }

  // Throws the unique violation of utilisateur_pseudo_lower_key when the nickname is taken.
  public async updateNickname(userId: string, nickname: string): Promise<void> {
    await this.database.query('UPDATE utilisateur SET pseudo = $2 WHERE id_utilisateur = $1', [
      userId,
      nickname,
    ]);
  }

  // Sets the new avatar and returns the previous one, read under the row lock of the same statement.
  public async replaceAvatarUrl(userId: string, avatarUrl: string): Promise<string | null> {
    const [row] = await this.database.query<{ previousUrl: string | null }>(
      `WITH previous AS (
         SELECT avatar_url FROM utilisateur WHERE id_utilisateur = $1 FOR NO KEY UPDATE
       )
       UPDATE utilisateur SET avatar_url = $2 FROM previous
       WHERE id_utilisateur = $1
       RETURNING previous.avatar_url AS "previousUrl"`,
      [userId, avatarUrl],
    );
    return row?.previousUrl ?? null;
  }

  /*
  Adds one dated row per consent whose value changes (cahier § 8.7: the history is the proof); an
  unchanged value adds nothing. The lock on the account row orders two saves of the same user, so the
  last row of each type is always the current choice.
  */
  public async recordConsents(userId: string, choices: ConsentChoices): Promise<void> {
    const changes = [
      { code: GEOLOCATION, granted: choices.geolocation },
      { code: NOTIFICATIONS_EMAIL, granted: choices.notificationsEmail },
    ].filter((change) => change.granted !== undefined);
    if (changes.length === 0) {
      return;
    }
    await this.database.transaction(async (transaction) => {
      await transaction.query(
        'SELECT 1 FROM utilisateur WHERE id_utilisateur = $1 FOR NO KEY UPDATE',
        [userId],
      );
      await transaction.query(
        `INSERT INTO consentement (type, accorde, id_utilisateur)
         SELECT wanted.type, wanted.granted, $1
         FROM unnest($2::text[], $3::boolean[]) AS wanted(type, granted)
         WHERE wanted.granted <> COALESCE((
           SELECT accorde FROM consentement
           WHERE id_utilisateur = $1 AND type = wanted.type
           ORDER BY date_consentement DESC LIMIT 1
         ), false)`,
        [userId, changes.map((change) => change.code), changes.map((change) => change.granted)],
      );
    });
  }
}
