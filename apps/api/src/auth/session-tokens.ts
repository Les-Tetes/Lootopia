// Tokens of a session (RG-17, cahier § 8.3): a JWT access token valid 15 minutes and a random
// refresh token valid 30 days, of which the database keeps only the SHA-256 hash.
import { createHash, randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;
export const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
// 256 random bits: the plain SHA-256 hash is enough, the value cannot be guessed (unlike a password).
const REFRESH_TOKEN_BYTES = 32;

// Claims of the access token: user id (sub), role codes and session id (sid).
export interface AccessTokenClaims {
  sub: string;
  roles: string[];
  sid: string;
}

export interface NewRefreshToken {
  // Sent to the client only, in the cookie.
  value: string;
  // Stored in SESSION.jeton_hash.
  hash: string;
  expiresAt: Date;
}

export function hashRefreshToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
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
