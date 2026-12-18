import { describe, expect, it, jest } from '@jest/globals';

import { AuthRepository } from './auth.repository';

import type { DatabaseService, Queryable } from '../database/database.service';

// Typed as the generic query function: a jest.fn mock cannot be (TS2322).
const queryReturningNoRow: Queryable['query'] = async () => {
  await Promise.resolve();
  return [];
};

// A database whose INSERT ... RETURNING gives no row, as a trigger hiding it would.
function databaseReturningNoRow(): DatabaseService {
  const queryable: Queryable = { query: queryReturningNoRow };
  return {
    query: queryable.query,
    transaction: jest.fn(
      async (work: (tx: Queryable) => Promise<unknown>) => await work(queryable),
    ),
  } as unknown as DatabaseService;
}

describe('AuthRepository.createPlayer', () => {
  it('createPlayer_insertReturnsNoRow_throwsInsteadOfUsingAnEmptyId', async () => {
    const repository = new AuthRepository(databaseReturningNoRow());

    await expect(
      repository.createPlayer({
        email: 'a@example.test',
        passwordHash: 'hash',
        nickname: 'a',
        createdAt: new Date(),
        session: { tokenHash: 'h', userAgent: null, expiresAt: new Date() },
      }),
    ).rejects.toThrow('INSERT returned no row');
  });
});
