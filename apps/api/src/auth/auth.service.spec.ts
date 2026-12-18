import { describe, expect, it, jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';

import type { PrismaService } from '../prisma/prisma.service';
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

function uniqueViolation(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

// The address and the nickname look free on both checks, but the insert hits a unique index.
function serviceWithRolledBackCompetitor(): AuthService {
  const prisma = {
    $queryRaw: jest
      .fn<() => Promise<unknown>>()
      .mockResolvedValue([{ email: false, nickname: false }]),
    user: { create: jest.fn<() => Promise<unknown>>().mockRejectedValue(uniqueViolation()) },
  } as unknown as PrismaService;
  const passwords = {
    hash: jest.fn<() => Promise<string>>().mockResolvedValue('hash'),
  } as unknown as PasswordHasher;
  return new AuthService(
    prisma,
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
