/*
Queries of the sign-up, the login and the authentication guard (CU1.1, CU1.2, RG-17). Tables and
columns stay in French (cahier § 7.2); the aliases give the English names of the code (§ 7.7).
Every value is a parameter ($1, $2...). The password hash is read by the login lookup only.
*/
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

import { isAccountActive, toAccountStatus } from './account-status';

import type { AccountStatus } from './account-status';

export const PLAYER_ROLE = 'JOUEUR';

export interface LoginCandidate {
  id: string;
  passwordHash: string | null;
  nickname: string | null;
  accountStatus: AccountStatus;
  suspensionEndsAt: Date | null;
  sanctionReason: string | null;
}

export interface NewSession {
  tokenHash: string;
  userAgent: string | null;
  expiresAt: Date;
}

export interface NewPlayer {
  email: string;
  passwordHash: string;
  nickname: string;
  createdAt: Date;
  session: NewSession;
}

export interface SessionAccount {
  userId: string;
  revokedAt: Date | null;
  expiresAt: Date;
  accountStatus: AccountStatus;
  suspensionEndsAt: Date | null;
}

export interface SessionRotation {
  sessionId: string;
  // SHA-256 of the secret read in the cookie.
  presentedHash: string;
  next: Omit<NewSession, 'userAgent'>;
  now: Date;
}

// Why a refresh is refused, or the user of the renewed session.
export type RotationOutcome =
  | { status: 'ROTATED'; user: { id: string; nickname: string; roles: string[] } }
  | { status: 'UNKNOWN' | 'CLOSED' | 'REUSED' | 'INACTIVE' };

interface LockedSession {
  isCurrentToken: boolean;
  isPreviousToken: boolean;
  revokedAt: Date | null;
  expiresAt: Date;
  userId: string;
  nickname: string | null;
  accountStatus: string;
  suspensionEndsAt: Date | null;
}

// INSERT ... RETURNING always gives the new row; a missing one must stop the request, not become an id.
function requiredRow<Row>(row: Row | undefined): Row {
  if (row === undefined) {
    throw new Error('INSERT returned no row');
  }
  return row;
}

@Injectable()
export class AuthRepository {
  public constructor(private readonly database: DatabaseService) {}

  // lower(email) = lower($1) uses the unique index utilisateur_email_lower_key.
  public async findLoginCandidate(email: string): Promise<LoginCandidate | undefined> {
    const [row] = await this.database.query<LoginCandidate>(
      `SELECT id_utilisateur AS "id", mdp_hash AS "passwordHash", pseudo AS "nickname",
              statut_compte::text AS "accountStatus", fin_suspension AS "suspensionEndsAt",
              motif_sanction AS "sanctionReason"
       FROM utilisateur WHERE lower(email) = lower($1)`,
      [email],
    );
    return row === undefined
      ? undefined
      : { ...row, accountStatus: toAccountStatus(row.accountStatus) };
  }

  // Which of the two identifiers an account already uses, whatever their case (unique indexes).
  public async findTakenIdentifiers(
    email: string,
    nickname: string,
  ): Promise<{ email: boolean; nickname: boolean }> {
    const [row] = await this.database.query<{ email: boolean; nickname: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM utilisateur WHERE lower(email) = lower($1)) AS "email",
              EXISTS (SELECT 1 FROM utilisateur WHERE lower(pseudo) = lower($2)) AS "nickname"`,
      [email, nickname],
    );
    if (row === undefined) {
      throw new Error('EXISTS query returned no row');
    }
    return row;
  }

  /*
  The account, its Player role and its first session in ONE statement (one round trip, atomic: no
  BEGIN/COMMIT). The data-modifying WITH clauses all run; the foreign keys are checked at the end.
  */
  public async createPlayer(player: NewPlayer): Promise<{ userId: string; sessionId: string }> {
    const [row] = await this.database.query<{ userId: string; sessionId: string }>(
      `WITH created AS (
         INSERT INTO utilisateur (email, mdp_hash, pseudo, cgu_acceptees_le, derniere_connexion_le)
         VALUES ($1, $2, $3, $4, $4) RETURNING id_utilisateur
       ), granted AS (
         INSERT INTO posseder (id_utilisateur, code_role) SELECT id_utilisateur, $5 FROM created
       )
       INSERT INTO session (jeton_hash, agent_utilisateur, date_expiration, id_utilisateur)
       SELECT $6, $7, $8, id_utilisateur FROM created
       RETURNING id_utilisateur AS "userId", id_session AS "sessionId"`,
      [
        player.email,
        player.passwordHash,
        player.nickname,
        player.createdAt,
        PLAYER_ROLE,
        player.session.tokenHash,
        player.session.userAgent,
        player.session.expiresAt,
      ],
    );
    return requiredRow(row);
  }

  /*
  The last login date (RG-20), a new session and the roles of the account in ONE statement (one round
  trip, atomic). Measured against the former transaction of five statements: 3.8-4.8 ms -> 1.8-2.1 ms.
  */
  public async openSession(
    userId: string,
    loggedInAt: Date,
    session: NewSession,
  ): Promise<{ sessionId: string; roles: string[] }> {
    const [row] = await this.database.query<{ sessionId: string; roles: string[] }>(
      `WITH logged AS (
         UPDATE utilisateur SET derniere_connexion_le = $2 WHERE id_utilisateur = $1
         RETURNING id_utilisateur
       ), opened AS (
         INSERT INTO session (jeton_hash, agent_utilisateur, date_expiration, id_utilisateur)
         SELECT $3, $4, $5, id_utilisateur FROM logged RETURNING id_session
       )
       SELECT id_session AS "sessionId",
              ARRAY(SELECT code_role FROM posseder WHERE id_utilisateur = $1 ORDER BY code_role)::text[] AS "roles"
       FROM opened`,
      [userId, loggedInAt, session.tokenHash, session.userAgent, session.expiresAt],
    );
    return requiredRow(row);
  }

  // One query by primary key: the session and the status of its account.
  public async findSessionAccount(sessionId: string): Promise<SessionAccount | undefined> {
    const [row] = await this.database.query<SessionAccount>(
      `SELECT s.id_utilisateur AS "userId", s.date_revocation AS "revokedAt",
              s.date_expiration AS "expiresAt", u.statut_compte::text AS "accountStatus",
              u.fin_suspension AS "suspensionEndsAt"
       FROM session s JOIN utilisateur u ON u.id_utilisateur = s.id_utilisateur
       WHERE s.id_session = $1`,
      [sessionId],
    );
    return row === undefined
      ? undefined
      : { ...row, accountStatus: toAccountStatus(row.accountStatus) };
  }

  /*
  Rotation of the refresh token (RG-17, Figure 8), in one transaction. The session row is locked
  (FOR NO KEY UPDATE, no foreign key points at session): two refreshes with the same token run one after the other, and the second finds it as
  the previous hash. The secret is compared in SQL: hashes never reach the application. A plain
  comparison is enough: it compares SHA-256 hashes of 256 random bits, and timing on a hash says nothing usable
  about the secret. The roles come back
  in the UPDATE (read again at each refresh: a role granted or withdrawn applies then). The previous token closes the session (reuse); any other wrong secret is only refused.
  */
  public async rotateSession(rotation: SessionRotation): Promise<RotationOutcome> {
    return await this.database.transaction(async (transaction) => {
      const [session] = await transaction.query<LockedSession>(
        `SELECT s.jeton_hash = $2 AS "isCurrentToken", s.jeton_hash_precedent = $2 AS "isPreviousToken",
                s.date_revocation AS "revokedAt",
                s.date_expiration AS "expiresAt", s.id_utilisateur AS "userId", u.pseudo AS "nickname",
                u.statut_compte::text AS "accountStatus", u.fin_suspension AS "suspensionEndsAt"
         FROM session s JOIN utilisateur u ON u.id_utilisateur = s.id_utilisateur
         WHERE s.id_session = $1
         FOR NO KEY UPDATE OF s`,
        [rotation.sessionId, rotation.presentedHash],
      );
      if (session === undefined) {
        return { status: 'UNKNOWN' };
      }
      if (session.revokedAt !== null || session.expiresAt.getTime() <= rotation.now.getTime()) {
        return { status: 'CLOSED' };
      }
      // The token replaced by the last renewal comes back: stolen or replayed, the session closes.
      if (session.isPreviousToken) {
        await transaction.query('UPDATE session SET date_revocation = $2 WHERE id_session = $1', [
          rotation.sessionId,
          rotation.now,
        ]);
        return { status: 'REUSED' };
      }
      // A secret never issued for this session (or older than the last renewal): refused, but the session
      // is left as it is, so that knowing a session id is not enough to close it.
      if (!session.isCurrentToken) {
        return { status: 'UNKNOWN' };
      }
      const account = { ...session, accountStatus: toAccountStatus(session.accountStatus) };
      if (!isAccountActive(account, rotation.now)) {
        return { status: 'INACTIVE' };
      }
      // The new token is valid 30 days: the session lasts as long as its cookie (RG-17).
      const [rotated] = await transaction.query<{ roles: string[] }>(
        `UPDATE session SET jeton_hash_precedent = jeton_hash, jeton_hash = $2,
                date_derniere_utilisation = $3, date_expiration = $4
         WHERE id_session = $1
         RETURNING ARRAY(SELECT code_role FROM posseder WHERE id_utilisateur = $5 ORDER BY code_role)::text[] AS "roles"`,
        [
          rotation.sessionId,
          rotation.next.tokenHash,
          rotation.now,
          rotation.next.expiresAt,
          session.userId,
        ],
      );
      return {
        status: 'ROTATED',
        user: {
          id: session.userId,
          nickname: session.nickname ?? '',
          roles: requiredRow(rotated).roles,
        },
      };
    });
  }
}
