import { createHash } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';

import { Role } from './roles';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  AccessTokenService,
  accessTokenJwtOptions,
  createRefreshToken,
  hashRefreshToken,
  REFRESH_TOKEN_LIFETIME_MS,
} from './session-tokens';

const SECRET = 'test-secret-of-at-least-32-chars!';
const CLAIMS = { sub: 'user-id', role: Role.Player, sid: 'session-id' };

function encode(part: object): string {
  return Buffer.from(JSON.stringify(part)).toString('base64url');
}

function service(options: ConstructorParameters<typeof JwtService>[0] = {}): AccessTokenService {
  return new AccessTokenService(new JwtService({ ...accessTokenJwtOptions(SECRET), ...options }));
}

describe('createRefreshToken (RG-17)', () => {
  it('createRefreshToken_now_returnsRandomValueItsSha256HashAnd30DayExpiry', () => {
    const now = new Date('2026-12-17T10:00:00.000Z');

    const token = createRefreshToken(now);

    expect(token.hash).toBe(createHash('sha256').update(token.value).digest('hex'));
    expect(token.hash).toBe(hashRefreshToken(token.value));
    expect(token.expiresAt.getTime() - now.getTime()).toBe(REFRESH_TOKEN_LIFETIME_MS);
    expect(token.value).toMatch(/^[\w-]{43}$/u);
    expect(createRefreshToken(now).value).not.toBe(token.value);
  });
});

describe('AccessTokenService', () => {
  it('verify_tokenItSigned_returnsTheClaims', async () => {
    const tokens = service();

    await expect(tokens.verify(await tokens.sign(CLAIMS))).resolves.toEqual(CLAIMS);
  });

  it('verify_tamperedToken_returnsUndefined', async () => {
    const tokens = service();
    const token = await tokens.sign(CLAIMS);

    await expect(tokens.verify(`${token}x`)).resolves.toBeUndefined();
  });

  it('verify_tokenSignedWithAnotherSecret_returnsUndefined', async () => {
    const other = service({ secret: 'another-secret-of-at-least-32-chars' });

    await expect(service().verify(await other.sign(CLAIMS))).resolves.toBeUndefined();
  });

  it('verify_expiredToken_returnsUndefined', async () => {
    const expired = service({
      signOptions: { ...accessTokenJwtOptions(SECRET).signOptions, expiresIn: -1 },
    });

    await expect(service().verify(await expired.sign(CLAIMS))).resolves.toBeUndefined();
  });

  it('verify_tokenWithoutSessionId_returnsUndefined', async () => {
    const jwt = new JwtService({ secret: SECRET });
    const token = await jwt.signAsync({ sub: 'user-id', role: Role.Player });

    await expect(service().verify(token)).resolves.toBeUndefined();
  });

  it('verify_unsignedNoneToken_returnsUndefined', async () => {
    const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode(CLAIMS)}.`;

    await expect(service().verify(token)).resolves.toBeUndefined();
  });

  it('sign_claims_addsLootopiaIssuerAndAudience', async () => {
    const token = await service().sign(CLAIMS);

    expect(new JwtService().decode(token)).toMatchObject({
      iss: ACCESS_TOKEN_ISSUER,
      aud: ACCESS_TOKEN_AUDIENCE,
    });
  });

  it('verify_sameSecretWithoutIssuerOrAudience_returnsUndefined', async () => {
    const jwt = new JwtService({ secret: SECRET });
    const token = await jwt.signAsync({ ...CLAIMS });

    await expect(service().verify(token)).resolves.toBeUndefined();
  });

  it('verify_otherAudience_returnsUndefined', async () => {
    const jwt = new JwtService({ secret: SECRET });
    const token = await jwt.signAsync(
      { ...CLAIMS },
      { issuer: ACCESS_TOKEN_ISSUER, audience: 'other' },
    );

    await expect(service().verify(token)).resolves.toBeUndefined();
  });
});

describe('AccessTokenService role claim (cahier § 4.2)', () => {
  it('verify_tokenWithAnUnknownRole_returnsUndefined', async () => {
    const token = await new JwtService(accessTokenJwtOptions(SECRET)).signAsync({
      ...CLAIMS,
      role: 3,
    });

    await expect(service().verify(token)).resolves.toBeUndefined();
  });

  it.each([
    ['missing', undefined],
    ['negative', -1],
    ['not an integer', 1.5],
    ['a string', '2'],
    ['a role code of the former model', 'ADMINISTRATEUR'],
    ['a list', [Role.Administrator]],
  ])('verify_roleClaimThatIs_%s_returnsUndefined', async (_case, role) => {
    const token = await new JwtService(accessTokenJwtOptions(SECRET)).signAsync({
      ...CLAIMS,
      role,
    });

    await expect(service().verify(token)).resolves.toBeUndefined();
  });

  it.each([Role.Player, Role.Organizer, Role.Administrator])(
    'verify_roleClaim_%s_isKept',
    async (role) => {
      const token = await service().sign({ ...CLAIMS, role });

      await expect(service().verify(token)).resolves.toEqual({ ...CLAIMS, role });
    },
  );
});
