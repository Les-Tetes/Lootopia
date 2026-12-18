// Shared setup of the data model integration tests (issues P001-002, P001-082).
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`),
// pointing to a local database where `npm run db:migrate` has run.
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll } from '@jest/globals';
import { Pool } from 'pg';

import { readTestDatabaseUrl } from './test-database-url';

import type { PoolClient, QueryResultRow } from 'pg';

// A connection inside a transaction that the test rolls back.
export type Transaction = PoolClient;

// SQLSTATE of a unique constraint (or unique index) rejecting a row, and of a foreign key
// declared ON DELETE RESTRICT rejecting the deletion of a referenced row (restrict_violation).
export const UNIQUE_VIOLATION = { code: '23505' };
export const RESTRICT_VIOLATION = { code: '23001' };

class RollbackSignal extends Error {}

export interface TestDatabase {
  pool: () => Pool;
  // Runs the work in a transaction, then rolls it back, so that the database stays empty.
  inRolledBackTransaction: (work: (tx: Transaction) => Promise<void>) => Promise<void>;
}

// Connects to the test database before the tests of the calling file and disconnects after them.
export function useTestDatabase(): TestDatabase {
  let testPool: Pool | undefined;
  beforeAll(async () => {
    testPool = new Pool({ connectionString: await readTestDatabaseUrl(), max: 2 });
  });
  afterAll(async () => {
    await testPool?.end();
  });
  const pool = (): Pool => {
    if (testPool === undefined) {
      throw new Error('The test database is only available inside a test.');
    }
    return testPool;
  };
  const inRolledBackTransaction = async (
    work: (tx: Transaction) => Promise<void>,
  ): Promise<void> => {
    const client = await pool().connect();
    try {
      await client.query('BEGIN');
      await work(client);
      throw new RollbackSignal('rollback');
    } catch (error: unknown) {
      if (!(error instanceof RollbackSignal)) {
        throw error;
      }
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  };
  return { pool, inRolledBackTransaction };
}

// The first row of a query, or an error: for the INSERT ... RETURNING of the fixtures.
export async function one<Row extends QueryResultRow>(
  tx: Transaction,
  text: string,
  values: unknown[] = [],
): Promise<Row> {
  const { rows } = await tx.query<Row>(text, values);
  const [row] = rows;
  if (row === undefined) {
    throw new Error('The query returned no row.');
  }
  return row;
}

// The number of rows of a table that match a condition (the caller writes the condition).
export async function countRows(tx: Transaction, text: string, values: unknown[]): Promise<number> {
  const { count } = await one<{ count: number }>(
    tx,
    `SELECT count(*)::int AS count ${text}`,
    values,
  );
  return count;
}

// A unique e-mail by default: test files run in parallel, and the same e-mail would make
// their transactions wait for each other on the unique index.
export async function createUser(
  tx: Transaction,
  email = `user-${randomUUID()}@example.test`,
): Promise<string> {
  const user = await one<{ id: string }>(
    tx,
    `INSERT INTO utilisateur (email, mdp_hash, pseudo, cgu_acceptees_le)
     VALUES ($1, 'hash', $2, now()) RETURNING id_utilisateur AS id`,
    [email, `player-${randomUUID()}`],
  );
  return user.id;
}

export async function createHunt(
  tx: Transaction,
  organizerId: string,
  accessCode: string | null = null,
): Promise<string> {
  const hunt = await one<{ id: string }>(
    tx,
    `INSERT INTO chasse (titre, thematique, visibilite, type_acces, code_acces, id_organisateur)
     VALUES ('Hunt', 'History', 'PUBLIQUE', 'LIBRE', $1, $2) RETURNING id_chasse AS id`,
    [accessCode, organizerId],
  );
  return hunt.id;
}

// A player and a hunt organized by someone else.
export async function createPlayerAndHunt(
  tx: Transaction,
): Promise<{ playerId: string; huntId: string }> {
  const organizerId = await createUser(tx);
  const playerId = await createUser(tx);
  return { playerId, huntId: await createHunt(tx, organizerId) };
}

export async function createStep(tx: Transaction, huntId: string): Promise<string> {
  const step = await one<{ id: string }>(
    tx,
    `INSERT INTO etape (ordre, titre, latitude, longitude, mode_validation, id_chasse)
     VALUES (1, 'Step', 48.85, 2.35, 'POSITION', $1) RETURNING id_etape AS id`,
    [huntId],
  );
  return step.id;
}

export async function createParticipation(
  tx: Transaction,
  userId: string,
  huntId: string,
  arrivalRank: number | null = null,
): Promise<string> {
  const participation = await one<{ id: string }>(
    tx,
    `INSERT INTO participation (statut, id_utilisateur, id_chasse, rang_arrivee)
     VALUES ('ACCEPTEE', $1, $2, $3) RETURNING id_participation AS id`,
    [userId, huntId, arrivalRank],
  );
  return participation.id;
}

// A participation of a player in a hunt that has one step.
export async function createParticipationAndStep(
  tx: Transaction,
): Promise<{ participationId: string; stepId: string }> {
  const { playerId, huntId } = await createPlayerAndHunt(tx);
  const participationId = await createParticipation(tx, playerId, huntId);
  return { participationId, stepId: await createStep(tx, huntId) };
}
