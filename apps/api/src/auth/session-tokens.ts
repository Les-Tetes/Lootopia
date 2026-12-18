// Tokens of a session (RG-17, cahier § 8.3): a JWT access token valid 15 minutes and a random
// refresh token valid 30 days, of which the database keeps only the SHA-256 hash.
import { createHash, randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import type { JwtModuleOptions } from '@nestjs/jwt';

export const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;
export const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
// 256 random bits: the plain SHA-256 hash is enough, the value cannot be guessed (unlike a password).
const REFRESH_TOKEN_BYTES = 32;
// Issuer and audience of the access tokens: another JWT signed with the same secret (a later
// e-mail or reset link) is not accepted as an access token.
export const ACCESS_TOKEN_ISSUER = 'lootopia-api';
export const ACCESS_TOKEN_AUDIENCE = 'lootopia-pwa';

// The algorithm is fixed on both sides: a token signed otherwise (or `none`) is refused.
export function accessTokenJwtOptions(secret: string): JwtModuleOptions {
  const claims = { issuer: ACCESS_TOKEN_ISSUER, audience: ACCESS_TOKEN_AUDIENCE };
  return {
    secret,
    signOptions: { algorithm: 'HS256', expiresIn: ACCESS_TOKEN_LIFETIME_SECONDS, ...claims },
    verifyOptions: { algorithms: ['HS256'], ...claims },
  };
}

// Claims of the access token: user id (sub), role codes and session id (sid).
export interface AccessTokenClaims {
  sub: string;
  roles: string[];
  sid: string;
}

export interface NewRefreshToken {
  // Random secret, sent to the client only, in the cookie after the session id.
  value: string;
  // Stored in SESSION.jeton_hash.
  hash: string;
  expiresAt: Date;
}

export function hashRefreshToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/*
Value of the refresh cookie: "<session id>.<random secret>". The id names the session to read (one
lookup by primary key, cahier Figure 8); the hash of the secret is compared with session.jeton_hash.
The secret replaced by the last renewal (jeton_hash_precedent) is a reused (stolen) token: the session
closes. Any other secret is refused without touching the session.
*/
const REFRESH_COOKIE_VALUE =
  /^([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\.([\w-]{43})$/u;

export interface PresentedRefreshToken {
  sessionId: string;
  secretHash: string;
}

export function formatRefreshToken(sessionId: string, secret: string): string {
  return `${sessionId}.${secret}`;
}

// Undefined for a value that cannot be a refresh token (missing, truncated, forged format).
export function parseRefreshToken(value = ''): PresentedRefreshToken | undefined {
  const [, sessionId, secret] = REFRESH_COOKIE_VALUE.exec(value) ?? [];
  return sessionId === undefined || secret === undefined
    ? undefined
    : { sessionId, secretHash: hashRefreshToken(secret) };
}

export function createRefreshToken(now: Date): NewRefreshToken {
  const value = randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
  return {
    value,
    hash: hashRefreshToken(value),
    expiresAt: new Date(now.getTime() + REFRESH_TOKEN_LIFETIME_MS),
  };
}

@Injectable()
export class AccessTokenService {
  public constructor(private readonly jwt: JwtService) {}

  public async sign(claims: AccessTokenClaims): Promise<string> {
    return await this.jwt.signAsync({ ...claims });
  }

  // Undefined for a token that is malformed, expired, badly signed or without the expected claims.
  public async verify(token: string): Promise<AccessTokenClaims | undefined> {
    let payload: unknown;
    try {
      payload = await this.jwt.verifyAsync<object>(token);
    } catch {
      return undefined;
    }
    return isAccessTokenClaims(payload)
      ? { sub: payload.sub, roles: payload.roles, sid: payload.sid }
      : undefined;
  }
}

function isAccessTokenClaims(payload: unknown): payload is AccessTokenClaims {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const { sub, roles, sid } = payload as Record<string, unknown>;
  return (
    typeof sub === 'string' &&
    typeof sid === 'string' &&
    Array.isArray(roles) &&
    roles.every((role) => typeof role === 'string')
  );
}
