// Integration test of the single-statement writes of AuthRepository against a real PostgreSQL server.
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`).
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';

import { createTestEnvironment } from '../config/testing/test-environment';
import { DatabaseService } from '../database/database.service';
import { readTestDatabaseUrl } from '../database/testing/test-database-url';

import { AuthRepository } from './auth.repository';

import type { NewPlayer } from './auth.repository';

const UNIQUE_VIOLATION = { code: '23505' };

// Filled by beforeAll (an array is mutated, not reassigned).
const started: { database: DatabaseService; repository: AuthRepository }[] = [];

beforeAll(async () => {
  const database = new DatabaseService(
    createTestEnvironment({ databaseUrl: await readTestDatabaseUrl(), databasePoolMax: 2 }),
  );
  started.push({ database, repository: new AuthRepository(database) });
});

afterAll(async () => {
  await started.pop()?.database.onModuleDestroy();
});

function connected(): { database: DatabaseService; repository: AuthRepository } {
  const [instance] = started;
  if (instance === undefined) {
    throw new Error('The database is only available inside a test.');
  }
  return instance;
}

function newPlayer(email: string, nickname: string): NewPlayer {
  return {
    email,
    passwordHash: randomUUID(),
    nickname,
    createdAt: new Date('2026-12-18T10:00:00Z'),
    session: {
      tokenHash: randomUUID(),
      userAgent: null,
      expiresAt: new Date('2027-12-18T10:00:00Z'),
    },
  };
}

// The foreign keys of the account are RESTRICT: its sessions and roles go first.
async function deleteAccount(userId: string): Promise<void> {
  const { database } = connected();
  await database.query('DELETE FROM session WHERE id_utilisateur = $1', [userId]);
  await database.query('DELETE FROM posseder WHERE id_utilisateur = $1', [userId]);
  await database.query('DELETE FROM utilisateur WHERE id_utilisateur = $1', [userId]);
}

async function count(table: string, column: string, value: string): Promise<number> {
  const { database } = connected();
  const [row] = await database.query<{ total: string }>(
    `SELECT count(*) AS total FROM ${table} WHERE ${column} = $1`,
    [value],
  );
  return Number(row?.total);
}

describe('AuthRepository.createPlayer (integration)', () => {
  it('createPlayer_newAccount_storesAccountRoleAndSessionTogether', async () => {
    const { database, repository } = connected();
    const id = randomUUID();
    const player = newPlayer(`${id}@example.test`, id.slice(0, 20));

    const { userId, sessionId } = await repository.createPlayer(player);

    try {
      const account = await repository.findSessionAccount(sessionId);
      expect(account).toMatchObject({ userId, accountStatus: 'ACTIVE' });
      const roles = await database.query<{ code: string }>(
        'SELECT code_role AS code FROM posseder WHERE id_utilisateur = $1',
        [userId],
      );
      expect(roles).toEqual([{ code: 'JOUEUR' }]);
    } finally {
      await deleteAccount(userId);
    }
  });

  it('createPlayer_duplicateEmail_rejectsAndLeavesNothingBehind', async () => {
    const { repository } = connected();
    const id = randomUUID();
    const email = `${id}@example.test`;
    const { userId } = await repository.createPlayer(newPlayer(email, id.slice(0, 20)));
    const second = newPlayer(email.toUpperCase(), id.slice(0, 19));

    try {
      await expect(repository.createPlayer(second)).rejects.toMatchObject(UNIQUE_VIOLATION);

      // One statement is atomic: the failed attempt wrote no session and no role.
      expect(await count('session', 'jeton_hash', second.session.tokenHash)).toBe(0);
      expect(await count('utilisateur', 'pseudo', second.nickname)).toBe(0);
    } finally {
      await deleteAccount(userId);
    }
  });
});

describe('AuthRepository.openSession (integration)', () => {
  it('openSession_knownAccount_datesTheLoginOpensTheSessionAndReturnsTheRoles', async () => {
    const { database, repository } = connected();
    const id = randomUUID();
    const { userId } = await repository.createPlayer(
      newPlayer(`${id}@example.test`, id.slice(0, 20)),
    );
    await database.query(
      "INSERT INTO posseder (id_utilisateur, code_role) VALUES ($1, 'ORGANISATEUR')",
      [userId],
    );
    const loggedInAt = new Date('2026-12-19T08:30:00Z');
    const tokenHash = randomUUID();

    try {
      const { sessionId, roles } = await repository.openSession(userId, loggedInAt, {
        tokenHash,
        userAgent: 'jest',
        expiresAt: new Date('2027-12-19T08:30:00Z'),
      });

      expect(roles).toEqual(['JOUEUR', 'ORGANISATEUR']);
      expect(await repository.findSessionAccount(sessionId)).toMatchObject({ userId });
      const [account] = await database.query<{ lastLogin: Date }>(
        'SELECT derniere_connexion_le AS "lastLogin" FROM utilisateur WHERE id_utilisateur = $1',
        [userId],
      );
      expect(account?.lastLogin).toEqual(loggedInAt);
    } finally {
      await deleteAccount(userId);
    }
  });

  it('openSession_unknownAccount_throwsAndOpensNoSession', async () => {
    const { repository } = connected();
    const tokenHash = randomUUID();

    await expect(
      repository.openSession(randomUUID(), new Date(), {
        tokenHash,
        userAgent: null,
        expiresAt: new Date('2027-12-19T08:30:00Z'),
      }),
    ).rejects.toThrow('INSERT returned no row');

    expect(await count('session', 'jeton_hash', tokenHash)).toBe(0);
  });
});
