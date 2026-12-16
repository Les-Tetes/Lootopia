// Shared setup of the data model integration tests (issue P001-002).
// Needs DATABASE_URL: from the environment (CI) or from apps/api/.env (`docker compose up -d`),
// pointing to a local database where `prisma migrate deploy` has run.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

import { afterAll, beforeAll } from '@jest/globals';
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../generated/prisma/client';

import { isLocalDatabaseUrl } from './local-database-url';

import type { Prisma } from '../../generated/prisma/client';

export type Transaction = Prisma.TransactionClient;

// Prisma error code of a unique constraint (or unique index) rejecting a row.
export const UNIQUE_VIOLATION = { code: 'P2002' };

async function readUrlFromEnvironmentFile(): Promise<string | undefined> {
  try {
    return parseEnv(await readFile('apps/api/.env', 'utf8'))['DATABASE_URL'];
  } catch {
    return undefined;
  }
}

async function createTestPrismaClient(): Promise<PrismaClient> {
  const url = process.env['DATABASE_URL'] ?? (await readUrlFromEnvironmentFile());
  if (url === undefined || url === '') {
    throw new Error(
      'DATABASE_URL is required: start `docker compose up -d` and create apps/api/.env.',
    );
  }
  // These tests write to the database: never against a remote (shared) server.
  if (!isLocalDatabaseUrl(url)) {
    throw new Error(
      'DATABASE_URL must point to a local database (localhost) to run the integration tests.',
    );
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

class RollbackSignal extends Error {}

export interface TestDatabase {
  client: () => PrismaClient;
  // Runs the work in a transaction, then rolls it back, so that the database stays empty.
  inRolledBackTransaction: (work: (tx: Transaction) => Promise<void>) => Promise<void>;
}

// Connects to the test database before the tests of the calling file and disconnects after them.
export function useTestDatabase(): TestDatabase {
  let prisma: PrismaClient | undefined;
  beforeAll(async () => {
    prisma = await createTestPrismaClient();
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });
  const client = (): PrismaClient => {
    if (prisma === undefined) {
      throw new Error('The test database is only available inside a test.');
    }
    return prisma;
  };
  const inRolledBackTransaction = async (
    work: (tx: Transaction) => Promise<void>,
  ): Promise<void> => {
    try {
      await client().$transaction(async (tx) => {
        await work(tx);
        throw new RollbackSignal('rollback');
      });
    } catch (error: unknown) {
      if (!(error instanceof RollbackSignal)) {
        throw error;
      }
    }
  };
  return { client, inRolledBackTransaction };
}

// A unique e-mail by default: test files run in parallel, and the same e-mail would make
// their transactions wait for each other on the unique index.
export async function createUser(
  tx: Transaction,
  email = `user-${randomUUID()}@example.test`,
): Promise<string> {
  const user = await tx.user.create({
    data: {
      email,
      passwordHash: 'hash',
      nickname: `player-${randomUUID()}`,
      termsAcceptedAt: new Date(),
    },
  });
  return user.id;
}

export async function createHunt(
  tx: Transaction,
  organizerId: string,
  accessCode: string | null = null,
): Promise<string> {
  const hunt = await tx.hunt.create({
    data: {
      title: 'Hunt',
      theme: 'History',
      visibility: 'PUBLIQUE',
      accessType: 'LIBRE',
      accessCode,
      organizerId,
    },
  });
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
  const step = await tx.step.create({
    data: {
      order: 1,
      title: 'Step',
      latitude: 48.85,
      longitude: 2.35,
      validationMode: 'POSITION',
      huntId,
    },
  });
  return step.id;
}

export async function createParticipation(
  tx: Transaction,
  userId: string,
  huntId: string,
  arrivalRank: number | null = null,
): Promise<string> {
  const participation = await tx.participation.create({
    data: { status: 'ACCEPTED', userId, huntId, arrivalRank },
  });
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
