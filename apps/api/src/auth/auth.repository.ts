/*
Queries of the sign-up, the login and the authentication guard (CU1.1, CU1.2, RG-17). Tables and
columns stay in French (cahier § 7.2); the aliases give the English names of the code (§ 7.7).
Every value is a parameter ($1, $2...). The password hash is read by the login lookup only.
*/
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

import { toAccountStatus } from './account-status';

import type { Queryable } from '../database/database.service';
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

// INSERT ... RETURNING always gives the new row; a missing one must stop the request, not become an id.
function requiredId(row: { id: string } | undefined): string {
  if (row === undefined) {
    throw new Error('INSERT returned no row');
  }
  return row.id;
}

async function insertSession(
  database: Queryable,
  userId: string,
  session: NewSession,
): Promise<string> {
  const [row] = await database.query<{ id: string }>(
    `INSERT INTO session (jeton_hash, agent_utilisateur, date_expiration, id_utilisateur)
     VALUES ($1, $2, $3, $4) RETURNING id_session AS id`,
    [session.tokenHash, session.userAgent, session.expiresAt, userId],
  );
  return requiredId(row);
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

  // One transaction: the account, its Player role and its first session; returns their ids.
  public async createPlayer(player: NewPlayer): Promise<{ userId: string; sessionId: string }> {
    return await this.database.transaction(async (transaction) => {
      const [user] = await transaction.query<{ id: string }>(
        `INSERT INTO utilisateur (email, mdp_hash, pseudo, cgu_acceptees_le, derniere_connexion_le)
         VALUES ($1, $2, $3, $4, $4) RETURNING id_utilisateur AS id`,
        [player.email, player.passwordHash, player.nickname, player.createdAt],
      );
      const userId = requiredId(user);
      await transaction.query('INSERT INTO posseder (id_utilisateur, code_role) VALUES ($1, $2)', [
        userId,
        PLAYER_ROLE,
      ]);
      return { userId, sessionId: await insertSession(transaction, userId, player.session) };
    });
  }

  // One transaction: the last login date (RG-20), a new session; returns it with the roles.
  public async openSession(
    userId: string,
    loggedInAt: Date,
    session: NewSession,
  ): Promise<{ sessionId: string; roles: string[] }> {
    return await this.database.transaction(async (transaction) => {
      await transaction.query(
        'UPDATE utilisateur SET derniere_connexion_le = $2 WHERE id_utilisateur = $1',
        [userId, loggedInAt],
      );
      const sessionId = await insertSession(transaction, userId, session);
      const roles = await transaction.query<{ code: string }>(
        'SELECT code_role AS "code" FROM posseder WHERE id_utilisateur = $1 ORDER BY code_role',
        [userId],
      );
      return { sessionId, roles: roles.map((role) => role.code) };
    });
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
}
