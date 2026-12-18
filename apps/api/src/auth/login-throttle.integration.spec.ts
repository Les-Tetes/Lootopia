// Integration test of the limits of the login attempts (issue #27, RG-18) on the whole API and a real
// database, with a simulated clock. Each test has its own client IP address, so its own counters.
import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createTestEnvironment } from '../config/testing/test-environment';

import {
  LOGIN_THROTTLE_WINDOW_MS,
  loginPairKey,
  LoginThrottle,
  MAX_LOGIN_ATTEMPTS_PER_IP,
  MAX_LOGIN_FAILURES,
} from './login-throttle';
import { LoginThrottleRepository } from './login-throttle.repository';
import { PASSWORD, useAuthTestApp, WRONG_PASSWORD } from './testing/auth-test-app';

import type { ThrottlerStorage } from '@nestjs/throttler';

const auth = useAuthTestApp({ trustedProxyHops: 1 });
const client = { ip: '', count: 0 };

function nextIp(): string {
  client.count += 1;
  return `198.51.100.${String(client.count)}`;
}

function unknownEmail(): string {
  return `nobody-${randomUUID()}@example.test`;
}

async function logIn(email: string, password: string, ip = client.ip): Promise<Response> {
  return await auth.post('/auth/login', { email, password }, ip);
}

async function failTimes(email: string, times: number): Promise<number[]> {
  const statuses: number[] = [];
  for (let attempt = 0; attempt < times; attempt += 1) {
    const response = await logIn(email, WRONG_PASSWORD);
    statuses.push(response.status);
  }
  return statuses;
}

function advanceClock(milliseconds: number): void {
  jest.setSystemTime(Date.now() + milliseconds);
}

beforeEach(() => {
  client.ip = nextIp();
  // Only Date is simulated: the timers of the HTTP server and of the database driver stay real.
  jest.useFakeTimers({
    now: Date.now(),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('POST /auth/login: failures of an (e-mail, IP address) pair (RG-18)', () => {
  it('login_sixthAttemptAfterFiveFailures_returns429EvenWithTheRightPassword', async () => {
    const { email } = await auth.registeredPlayer();

    const failures = await failTimes(email, MAX_LOGIN_FAILURES);
    const blocked = await logIn(email, PASSWORD);

    expect(failures).toEqual([401, 401, 401, 401, 401]);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('900');
    expect(blocked.headers.get('set-cookie')).toBeNull();
  });

  it('login_blockedPair_sameAnswerForExistingAndUnknownEmail', async () => {
    const { email } = await auth.registeredPlayer();
    const unknown = unknownEmail();
    await failTimes(email, MAX_LOGIN_FAILURES);
    await failTimes(unknown, MAX_LOGIN_FAILURES);

    const known = await logIn(email, PASSWORD);
    const other = await logIn(unknown, PASSWORD);

    expect([known.status, other.status]).toEqual([429, 429]);
    expect(known.headers.get('retry-after')).toBe(other.headers.get('retry-after'));
    const [knownBody, otherBody] = await Promise.all([known.json(), other.json()]);
    expect(knownBody).toEqual(otherBody);
    expect(knownBody).toMatchObject({ code: 'LOGIN_BLOCKED' });
  });

  it('login_blockedPairFromAnotherIpAddress_returns200', async () => {
    const { email } = await auth.registeredPlayer();
    await failTimes(email, MAX_LOGIN_FAILURES);

    const response = await logIn(email, PASSWORD, nextIp());

    expect(response.status).toBe(200);
  });

  it('login_sameEmailInAnotherCaseOrWithSpaces_countsForTheSamePair', async () => {
    const email = unknownEmail();
    await failTimes(email, MAX_LOGIN_FAILURES);

    const response = await logIn(` ${email.toUpperCase()} `, WRONG_PASSWORD);

    expect(response.status).toBe(429);
  });

  // PostgreSQL reads İ (U+0130) as i, so the login finds the account: it must not get a second counter.
  it('login_blockedEmailTypedWithADottedCapitalI_returns429', async () => {
    const email = auth.uniqueEmail().replace('player', 'pirate');
    const typed = email.replace('i', '\u{130}');
    await failTimes(email, MAX_LOGIN_FAILURES);

    const response = await logIn(typed, WRONG_PASSWORD);

    expect(response.status).toBe(429);
  });
});

describe('POST /auth/login: end of a block and reset of the counter (RG-18)', () => {
  it('login_successBeforeTheFifthFailure_resetsTheCounter', async () => {
    const { email } = await auth.registeredPlayer();
    await failTimes(email, MAX_LOGIN_FAILURES - 1);
    const success = await logIn(email, PASSWORD);

    const failures = await failTimes(email, MAX_LOGIN_FAILURES - 1);

    expect(success.status).toBe(200);
    expect(failures).toEqual([401, 401, 401, 401]);
  });

  it('login_blockedPair_isUnblockedAfter15Minutes', async () => {
    const { email } = await auth.registeredPlayer();
    await failTimes(email, MAX_LOGIN_FAILURES);

    advanceClock(LOGIN_THROTTLE_WINDOW_MS - 1000);
    const before = await logIn(email, PASSWORD);
    advanceClock(1000);
    const after = await logIn(email, PASSWORD);

    expect([before.status, after.status]).toEqual([429, 200]);
    expect(before.headers.get('retry-after')).toBe('1');
  });

  it('login_failuresOlderThan15Minutes_areForgotten', async () => {
    const email = unknownEmail();
    await failTimes(email, MAX_LOGIN_FAILURES - 1);
    advanceClock(LOGIN_THROTTLE_WINDOW_MS);

    const failures = await failTimes(email, MAX_LOGIN_FAILURES + 1);

    expect(failures).toEqual([401, 401, 401, 401, 401, 429]);
  });
});

describe('POST /auth/login: storage of the failures (RG-18)', () => {
  it('login_simultaneousWrongPasswords_checksFiveOnly', async () => {
    const email = unknownEmail();

    const responses = await Promise.all(
      Array.from({ length: 12 }, async () => await logIn(email, WRONG_PASSWORD)),
    );

    const checked = responses.filter((response) => response.status === 401);
    const blocked = responses.filter((response) => response.status === 429);
    expect([checked.length, blocked.length]).toEqual([MAX_LOGIN_FAILURES, 7]);
  });

  it('login_failure_storesOnlyAKeyedHash', async () => {
    const email = unknownEmail();
    await failTimes(email, 1);

    const key = loginPairKey(createTestEnvironment().jwtSecret, email, client.ip);
    const rows = await auth
      .database()
      .query('SELECT * FROM blocage_connexion WHERE cle = $1', [key]);

    expect(key).toMatch(/^[\da-f]{64}$/u);
    expect(rows).toMatchObject([{ cle: key, echecs: 1, bloque_jusqu_au: null }]);
  });
});

describe('POST /auth/login: attempts of an IP address (RG-18)', () => {
  it('login_twentyFirstAttemptOfAnIpAddress_returns429UntilTheWindowIsOver', async () => {
    const { email } = await auth.registeredPlayer();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < MAX_LOGIN_ATTEMPTS_PER_IP; attempt += 1) {
      const response = await logIn(unknownEmail(), WRONG_PASSWORD);
      statuses.push(response.status);
    }

    const blocked = await logIn(email, PASSWORD);
    const otherIp = await logIn(email, PASSWORD, nextIp());
    advanceClock(LOGIN_THROTTLE_WINDOW_MS);
    const later = await logIn(email, PASSWORD);

    expect(new Set(statuses)).toEqual(new Set([401]));
    expect([blocked.status, otherIp.status, later.status]).toEqual([429, 200, 200]);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    await expect(blocked.json()).resolves.toMatchObject({ code: 'LOGIN_BLOCKED' });
  });
});

// An IPv6 client usually owns a /64 block: changing address inside it must not give new counters.
describe('POST /auth/login: IPv6 clients (RG-18)', () => {
  it('login_pairBlockedFromAnotherAddressOfTheSame64Block_returns429', async () => {
    const { email } = await auth.registeredPlayer();
    for (let attempt = 1; attempt <= MAX_LOGIN_FAILURES; attempt += 1) {
      await logIn(email, WRONG_PASSWORD, `2001:db8:0:1::${String(attempt)}`);
    }

    const sameBlock = await logIn(email, PASSWORD, '2001:db8:0:1:a:b:c:d');
    const otherBlock = await logIn(email, PASSWORD, '2001:db8:0:2::1');

    expect([sameBlock.status, otherBlock.status]).toEqual([429, 200]);
  });

  it('login_twentyFirstAttemptOfA64Block_returns429', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt <= MAX_LOGIN_ATTEMPTS_PER_IP; attempt += 1) {
      const ip = `2001:db8:0:3::${attempt.toString(16)}`;
      const response = await logIn(unknownEmail(), WRONG_PASSWORD, ip);
      statuses.push(response.status);
    }

    expect(statuses.filter((status) => status === 401)).toHaveLength(MAX_LOGIN_ATTEMPTS_PER_IP);
    expect(statuses.at(-1)).toBe(429);
  });
});

// Never blocks an IP address: only the limit of the pair is tested below.
const UNLIMITED_IP: ThrottlerStorage = {
  increment: jest.fn<ThrottlerStorage['increment']>().mockResolvedValue({
    totalHits: 1,
    timeToExpire: 900,
    isBlocked: false,
    timeToBlockExpire: 0,
  }),
};

async function wrongPassword(): Promise<undefined> {
  await Promise.resolve();
}

function throttleWithoutIpLimit(): LoginThrottle {
  const repository = new LoginThrottleRepository(auth.database());
  return new LoginThrottle(repository, 'test-secret', UNLIMITED_IP);
}

describe('LoginThrottle.attempt', () => {
  it('attempt_blockedPair_doesNotCheckThePassword', async () => {
    const throttle = throttleWithoutIpLimit();
    const email = unknownEmail();
    for (let attempt = 0; attempt < MAX_LOGIN_FAILURES; attempt += 1) {
      await throttle.attempt(email, client.ip, wrongPassword);
    }
    const checkPassword = jest.fn(wrongPassword);

    await expect(throttle.attempt(email, client.ip, checkPassword)).rejects.toMatchObject({
      status: 429,
    });
    expect(checkPassword).not.toHaveBeenCalled();
  });

  it('attempt_passwordNotChecked_isNotCountedAsAFailure', async () => {
    const throttle = throttleWithoutIpLimit();
    const email = unknownEmail();
    for (let attempt = 0; attempt < MAX_LOGIN_FAILURES - 1; attempt += 1) {
      await throttle.attempt(email, client.ip, wrongPassword);
    }
    const busy = new Error('busy');

    const checkPassword = jest.fn<() => Promise<undefined>>().mockRejectedValue(busy);

    // The fifth attempt sets the block before the check: the failed check must lift it.
    await expect(throttle.attempt(email, client.ip, checkPassword)).rejects.toBe(busy);

    await expect(throttle.attempt(email, client.ip, wrongPassword)).resolves.toBeUndefined();
    await expect(throttle.attempt(email, client.ip, wrongPassword)).rejects.toMatchObject({
      status: 429,
    });
  });
});
