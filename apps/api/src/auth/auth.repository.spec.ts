import { describe, expect, it, jest } from '@jest/globals';

import { AuthRepository } from './auth.repository';

import type { DatabaseService } from '../database/database.service';

// A database whose INSERT ... RETURNING gives no row, as a trigger hiding it would.
function databaseReturningNoRow(): DatabaseService {
  const query = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]);
  return { query } as unknown as DatabaseService;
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

describe('AuthRepository.openSession', () => {
  it('openSession_statementReturnsNoRow_throwsInsteadOfOpeningNoSession', async () => {
    const repository = new AuthRepository(databaseReturningNoRow());

    await expect(
      repository.openSession('user-1', new Date(), {
        tokenHash: 'h',
        userAgent: null,
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('INSERT returned no row');
  });
});

describe('AuthRepository.findTakenIdentifiers', () => {
  it('findTakenIdentifiers_queryReturnsNoRow_throwsInsteadOfReadingNotTaken', async () => {
    const repository = new AuthRepository(databaseReturningNoRow());

    await expect(repository.findTakenIdentifiers('a@example.test', 'a')).rejects.toThrow(
      'EXISTS query returned no row',
    );
  });
});
