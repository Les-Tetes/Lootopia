import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { HttpStatus } from '@nestjs/common';
// Loaded before @nestjs/throttler, which requires it (see below).
import '@nestjs/core';

import { rateLimitKey } from './rate-limit-key';

import type { ExecutionContext } from '@nestjs/common';

// Imported once @nestjs/common and @nestjs/core are loaded: @nestjs/throttler is a CommonJS package that
// requires those ES modules, which Jest refuses while it links the test's imports (see security.integration.spec.ts).
const guardModule = import('./user-write-limit.guard.js');

beforeAll(async () => {
  await guardModule;
}, 30_000);

const LIMIT = { name: 'avatar', limit: 2, windowMs: 60_000 };

interface StorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

type Increment = (
  key: string,
  ttl: number,
  limit: number,
  blockDuration: number,
  throttlerName: string,
) => Promise<StorageRecord>;

interface Guard {
  canActivate: (context: ExecutionContext) => Promise<boolean>;
}

function storageRecord(isBlocked: boolean, timeToBlockExpire = 0): StorageRecord {
  return { totalHits: isBlocked ? 3 : 1, timeToExpire: 60, isBlocked, timeToBlockExpire };
}

function contextOf(user: { id: string } | undefined): {
  context: ExecutionContext;
  setHeader: jest.Mock<(name: string, value: string) => void>;
} {
  const setHeader = jest.fn<(name: string, value: string) => void>();
  const http = {
    getRequest: (): unknown => ({ user }),
    getResponse: (): unknown => ({ setHeader }),
  };
  return { context: { switchToHttp: () => http } as unknown as ExecutionContext, setHeader };
}

async function guardWith(
  result: StorageRecord,
): Promise<{ guard: Guard; increment: jest.Mock<Increment> }> {
  const { UserWriteLimitGuard } = await guardModule;
  const increment = jest.fn<Increment>().mockResolvedValue(result);
  const GuardClass = UserWriteLimitGuard(LIMIT) as unknown as new (storage: {
    increment: Increment;
  }) => Guard;
  return { guard: new GuardClass({ increment }), increment };
}

describe('UserWriteLimitGuard', () => {
  it('canActivate_underTheLimit_letsTheRequestThrough', async () => {
    const { guard } = await guardWith(storageRecord(false));
    const { context, setHeader } = contextOf({ id: 'user-1' });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(setHeader).not.toHaveBeenCalled();
  });

  it('canActivate_overTheLimit_throws429WithRetryAfter', async () => {
    const { guard } = await guardWith(storageRecord(true, 42));
    const { context, setHeader } = contextOf({ id: 'user-1' });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '42');
  });

  it('canActivate_countsPerUserAndPerKindOfWrite', async () => {
    const { guard, increment } = await guardWith(storageRecord(false));

    await guard.canActivate(contextOf({ id: 'user-1' }).context);

    expect(increment).toHaveBeenCalledWith(
      rateLimitKey('user-avatar', 'user-1'),
      60_000,
      2,
      0,
      'user-avatar',
    );
  });

  it('canActivate_noSignedInUser_leavesItToTheAuthGuard', async () => {
    const { guard, increment } = await guardWith(storageRecord(true));

    await expect(guard.canActivate(contextOf(undefined).context)).resolves.toBe(true);
    expect(increment).not.toHaveBeenCalled();
  });
});
