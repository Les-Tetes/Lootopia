// Limits of the login attempts (RG-18, cahier § 8.3): five failures of the same (e-mail typed, IP address)
// pair block the pair for 15 minutes, and an IP address gets 20 attempts per 15 minutes, all e-mails together.
import { createHmac } from 'node:crypto';

import { HttpException, HttpStatus } from '@nestjs/common';

import { rateLimitKey } from '../http/rate-limit-key';

import type { PrismaService } from '../prisma/prisma.service';
import type { ThrottlerStorage } from '@nestjs/throttler';

export const MAX_LOGIN_FAILURES = 5;
export const MAX_LOGIN_ATTEMPTS_PER_IP = 20;
export const LOGIN_THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_BLOCKED_CODE = 'LOGIN_BLOCKED';

const IP_COUNTER_NAME = 'login';

// The same answer for both limits, and whether the e-mail matches an account or not (CU1.2).
export class LoginBlockedException extends HttpException {
  public constructor(public readonly retryAfterSeconds: number) {
    super(
      { code: LOGIN_BLOCKED_CODE, detail: 'Too many login attempts: try again later.' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

// Neither the e-mail nor the IP address is stored in clear. Keyed hash: a plain one could be reversed by
// trying every IP address. The e-mail is compared as the login does: without case or outer spaces.
export function loginPairKey(secret: string, email: string, ip: string): string {
  const pair = JSON.stringify(['login', email.trim().toLowerCase(), ip]);
  return createHmac('sha256', secret).update(pair).digest('hex');
}

// Built by a factory in AuthModule, which gives the in-memory counters of @nestjs/throttler.
export class LoginThrottle {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly secret: string,
    private readonly ipCounters: ThrottlerStorage,
  ) {}

  // Sliding window: an attempt leaves the count 15 minutes after it was made.
  private async countIpAttempt(ip: string): Promise<void> {
    const { isBlocked, timeToBlockExpire } = await this.ipCounters.increment(
      rateLimitKey(IP_COUNTER_NAME, ip),
      LOGIN_THROTTLE_WINDOW_MS,
      MAX_LOGIN_ATTEMPTS_PER_IP,
      0,
      IP_COUNTER_NAME,
    );
    if (isBlocked) {
      throw new LoginBlockedException(timeToBlockExpire);
    }
  }

  // Counts the attempt as a failure before the password is checked, in one atomic statement: requests sent
  // together cannot all read a counter that is still low. The fifth one sets the block. Failures are
  // counted over 15 minutes from the first one; an expired block is always older than that.
  private async reserveAttempt(key: string): Promise<void> {
    const now = new Date();
    const windowStart = new Date(now.getTime() - LOGIN_THROTTLE_WINDOW_MS);
    const blockEnd = new Date(now.getTime() + LOGIN_THROTTLE_WINDOW_MS);
    const reserved = await this.prisma.$executeRaw`
      INSERT INTO blocage_connexion AS b (cle, echecs, premier_echec_le)
      VALUES (${key}, 1, ${now}::timestamptz)
      ON CONFLICT (cle) DO UPDATE SET
        echecs = CASE WHEN b.premier_echec_le <= ${windowStart}::timestamptz THEN 1 ELSE b.echecs + 1 END,
        premier_echec_le = CASE WHEN b.premier_echec_le <= ${windowStart}::timestamptz
          THEN ${now}::timestamptz ELSE b.premier_echec_le END,
        bloque_jusqu_au = CASE WHEN b.premier_echec_le > ${windowStart}::timestamptz
          AND b.echecs + 1 >= ${MAX_LOGIN_FAILURES} THEN ${blockEnd}::timestamptz END
      WHERE b.bloque_jusqu_au IS NULL OR b.bloque_jusqu_au <= ${now}::timestamptz`;
    if (reserved === 0) {
      throw new LoginBlockedException(await this.secondsUntilUnblocked(key, now));
    }
  }

  private async secondsUntilUnblocked(key: string, now: Date): Promise<number> {
    const row = await this.prisma.loginThrottle.findUnique({
      where: { key },
      select: { lockedUntil: true },
    });
    // At least 1: the block may have been lifted since it was read.
    const remainingMs = (row?.lockedUntil ?? now).getTime() - now.getTime();
    return Math.max(1, Math.ceil(remainingMs / 1000));
  }

  private async reset(key: string): Promise<void> {
    await this.prisma.loginThrottle.deleteMany({ where: { key } });
  }

  // The password was not checked (hashing queue full, database error): this is not a failure.
  private async cancelAttempt(key: string): Promise<void> {
    await this.prisma.loginThrottle.updateMany({
      where: { key, failures: { gt: 0 } },
      data: { failures: { decrement: 1 }, lockedUntil: null },
    });
  }

  // Runs `checkPassword` unless the attempt is blocked (429). Its result is undefined for a wrong password,
  // which counts as a failure; any other result resets the counter of the pair.
  public async attempt<T>(
    email: string,
    ip: string,
    checkPassword: () => Promise<T | undefined>,
  ): Promise<T | undefined> {
    await this.countIpAttempt(ip);
    const key = loginPairKey(this.secret, email, ip);
    await this.reserveAttempt(key);
    let result: T | undefined;
    try {
      result = await checkPassword();
    } catch (error: unknown) {
      await this.cancelAttempt(key);
      throw error;
    }
    if (result !== undefined) {
      await this.reset(key);
    }
    return result;
  }
}
