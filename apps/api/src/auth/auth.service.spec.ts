import { describe, expect, it, jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { DatabaseError } from 'pg';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';

import type { AuthRepository } from './auth.repository';
import type { LoginThrottle } from './login-throttle';
import type { PasswordHasher } from './password-hasher';
import type { AccessTokenService } from './session-tokens';

const INPUT = Object.assign(new RegisterDto(), {
  email: 'player@example.test',
  nickname: 'Explorer',
  password: 'unused-by-the-fake-hasher',
  acceptTerms: true,
  confirmMinimumAge: true,
});

function uniqueViolation(): DatabaseError {
  const error = new DatabaseError('duplicate key value violates unique constraint', 0, 'error');
  error.code = '23505';
  return error;
}

// The address and the nickname look free on both checks, but the insert hits a unique index.
function serviceWithRolledBackCompetitor(): AuthService {
  const repository = {
    findTakenIdentifiers: jest
      .fn<() => Promise<unknown>>()
      .mockResolvedValue({ email: false, nickname: false }),
    createPlayer: jest.fn<() => Promise<unknown>>().mockRejectedValue(uniqueViolation()),
  } as unknown as AuthRepository;
  const passwords = {
    hash: jest.fn<() => Promise<string>>().mockResolvedValue('hash'),
  } as unknown as PasswordHasher;
  return new AuthService(
    repository,
    passwords,
    {} as unknown as AccessTokenService,
    {} as unknown as LoginThrottle,
  );
}

describe('AuthService.register', () => {
  it('register_uniqueViolationWithoutVisibleConflict_refusesWith409', async () => {
    const service = serviceWithRolledBackCompetitor();

    const actual = service.register(INPUT, undefined);

    await expect(actual).rejects.toBeInstanceOf(ConflictException);
    await expect(actual).rejects.toMatchObject({
      response: { code: 'REGISTRATION_REFUSED' },
    });
  });
});
