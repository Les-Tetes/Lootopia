import { createHash } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';

import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  AccessTokenService,
  accessTokenJwtOptions,
  createRefreshToken,
  formatRefreshToken,
  hashRefreshToken,
  parseRefreshToken,
  REFRESH_TOKEN_LIFETIME_MS,
} from './session-tokens';

const SECRET = 'test-secret-of-at-least-32-chars!';
const CLAIMS = { sub: 'user-id', roles: ['JOUEUR'], sid: 'session-id' };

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
    const token = await jwt.signAsync({ sub: 'user-id', roles: ['JOUEUR'] });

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

describe('parseRefreshToken (RG-17)', () => {
  const SESSION_ID = '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';
  const SECRET_VALUE = `${'A'.repeat(42)}_`;

  it('parseRefreshToken_formattedValue_returnsSessionIdAndSecretHash', () => {
    const actual = parseRefreshToken(formatRefreshToken(SESSION_ID, SECRET_VALUE));

    expect(actual).toEqual({ sessionId: SESSION_ID, secretHash: hashRefreshToken(SECRET_VALUE) });
  });

  it('parseRefreshToken_createdToken_roundTrips', () => {
    const token = createRefreshToken(new Date());

    expect(parseRefreshToken(formatRefreshToken(SESSION_ID, token.value))?.secretHash).toBe(
      token.hash,
    );
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['secret only (cookie of an older version)', SECRET_VALUE],
    ['not a uuid', `not-a-uuid.${SECRET_VALUE}`],
    ['short secret', `${SESSION_ID}.${SECRET_VALUE.slice(1)}`],
    ['long secret', `${SESSION_ID}.${SECRET_VALUE}A`],
    ['secret with a forbidden character', `${SESSION_ID}.${SECRET_VALUE.slice(1)}+`],
  ])('parseRefreshToken_%s_returnsUndefined', (_case, value) => {
    expect(parseRefreshToken(value)).toBeUndefined();
  });
});
