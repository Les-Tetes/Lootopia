// Limits of the login attempts (RG-18, cahier § 8.3): five failures of the same (e-mail typed, IP address)
// pair block the pair for 15 minutes, and an IP address gets 20 attempts per 15 minutes, all e-mails together.
// An IPv6 client counts as its /64 block in both.
import { createHmac } from 'node:crypto';

import { HttpException, HttpStatus } from '@nestjs/common';

import { clientNetwork } from '../http/client-network';
import { rateLimitKey } from '../http/rate-limit-key';

import type { LoginThrottleRepository } from './login-throttle.repository';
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

// Lower case one character at a time, as lower() does in PostgreSQL. JavaScript turns İ into two characters
// (i and a dot), PostgreSQL into i: the same account would get another counter for each spelling.
function lowerCase(text: string): string {
  return Array.from(text, (character) => character.toLowerCase().slice(0, character.length)).join(
    '',
  );
}

// Neither the e-mail nor the IP address is stored in clear. Keyed hash: a plain one could be reversed by
// trying every IP address. The e-mail is compared as the login does: without case or outer spaces.
export function loginPairKey(secret: string, email: string, ip: string): string {
  const pair = JSON.stringify(['login', lowerCase(email.trim()), ip]);
  return createHmac('sha256', secret).update(pair).digest('hex');
}

// Built by a factory in AuthModule, which gives the in-memory counters of @nestjs/throttler.
export class LoginThrottle {
  public constructor(
    private readonly repository: LoginThrottleRepository,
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

  // Counts the attempt as a failure before the password is checked: requests sent together cannot all read a
  // counter that is still low. The fifth one sets the block. Failures are counted over 15 minutes from the
  // first one.
  private async reserveAttempt(key: string): Promise<void> {
    const now = new Date();
    const isReserved = await this.repository.reserveAttempt(key, {
      now,
      windowStart: new Date(now.getTime() - LOGIN_THROTTLE_WINDOW_MS),
      blockEnd: new Date(now.getTime() + LOGIN_THROTTLE_WINDOW_MS),
      maxFailures: MAX_LOGIN_FAILURES,
    });
    if (isReserved) {
      return;
    }
    const blockEnd = await this.repository.findBlockEnd(key);
    // At least 1 second: the block may have been lifted since the attempt was refused.
    const remainingMs = (blockEnd ?? now).getTime() - now.getTime();
    throw new LoginBlockedException(Math.max(1, Math.ceil(remainingMs / 1000)));
  }

  // Runs `checkPassword` unless the attempt is blocked (429). Its result is undefined for a wrong password,
  // which counts as a failure; any other result resets the counter of the pair.
  public async attempt<T>(
    email: string,
    ip: string,
    checkPassword: () => Promise<T | undefined>,
  ): Promise<T | undefined> {
    const network = clientNetwork(ip);
    await this.countIpAttempt(network);
    const key = loginPairKey(this.secret, email, network);
    await this.reserveAttempt(key);
    let result: T | undefined;
    try {
      result = await checkPassword();
    } catch (error: unknown) {
      // The password was not checked (hashing queue full, database error): this is not a failure.
      await this.repository.cancelAttempt(key);
      throw error;
    }
    if (result !== undefined) {
      await this.repository.reset(key);
    }
    return result;
  }
}
