import { describe, expect, it, jest } from '@jest/globals';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { DatabaseError } from 'pg';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';

import type { AuthRepository, RotationOutcome } from './auth.repository';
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
  return new AuthService(repository, passwords, {} as unknown as AccessTokenService);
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

const SESSION_ID = '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';
const COOKIE = `${SESSION_ID}.${'s'.repeat(43)}`;

function refreshService(outcome: RotationOutcome): {
  service: AuthService;
  rotateSession: ReturnType<typeof jest.fn<() => Promise<RotationOutcome>>>;
  sign: ReturnType<typeof jest.fn<(claims: object) => Promise<string>>>;
} {
  const rotateSession = jest.fn<() => Promise<RotationOutcome>>().mockResolvedValue(outcome);
  const sign = jest.fn<(claims: object) => Promise<string>>().mockResolvedValue('access-token');
  const service = new AuthService(
    { rotateSession } as unknown as AuthRepository,
    {} as unknown as PasswordHasher,
    { sign } as unknown as AccessTokenService,
  );
  return { service, rotateSession, sign };
}

describe('AuthService.refresh (RG-17)', () => {
  it('refresh_malformedCookie_refusesWith401WithoutReadingTheDatabase', async () => {
    const { service, rotateSession } = refreshService({ status: 'UNKNOWN' });

    const actual = service.refresh('not-a-refresh-token');

    await expect(actual).rejects.toBeInstanceOf(UnauthorizedException);
    expect(rotateSession).not.toHaveBeenCalled();
  });

  it.each(['UNKNOWN', 'CLOSED', 'REUSED', 'INACTIVE'] as const)(
    'refresh_rotation%s_refusesWith401Unauthenticated',
    async (status) => {
      const { service } = refreshService({ status });

      const actual = service.refresh(COOKIE);

      await expect(actual).rejects.toMatchObject({
        status: 401,
        response: { code: 'UNAUTHENTICATED' },
      });
    },
  );

  it('refresh_rotated_returnsNewAccessTokenAndNewCookieOfTheSameSession', async () => {
    const user = { id: 'user-id', nickname: 'Explorer', roles: ['JOUEUR'] };
    const { service, sign } = refreshService({ status: 'ROTATED', user });

    const actual = await service.refresh(COOKIE);

    expect(sign).toHaveBeenCalledWith({ sub: 'user-id', roles: ['JOUEUR'], sid: SESSION_ID });
    expect(actual).toMatchObject({ accessToken: 'access-token', expiresIn: 900, user });
    expect(actual.refreshToken.value).toMatch(new RegExp(`^${SESSION_ID}\\.[\\w-]{43}$`, 'u'));
    expect(actual.refreshToken.value).not.toBe(COOKIE);
  });
});
