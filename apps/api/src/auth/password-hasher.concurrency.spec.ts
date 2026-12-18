// The Argon2 calls are replaced by stubs that wait, to count how many run at once.
import { describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';

const stub = {
  running: 0,
  peak: 0,
  releases: [] as (() => void)[],
  failNextHash: false,
  hashCalls: 0,
};

async function waitForRelease(): Promise<void> {
  stub.running += 1;
  stub.peak = Math.max(stub.peak, stub.running);
  await new Promise<void>((resolve) => {
    stub.releases.push(resolve);
  });
  stub.running -= 1;
}

jest.unstable_mockModule('@node-rs/argon2', () => ({
  hash: async (): Promise<string> => {
    stub.hashCalls += 1;
    if (stub.failNextHash) {
      stub.failNextHash = false;
      throw new Error('hash failed');
    }
    await waitForRelease();
    return '$argon2id$stub';
  },
  verify: async (): Promise<boolean> => {
    await waitForRelease();
    return true;
  },
}));

async function nextTurn(): Promise<void> {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

// Ends the stubbed calls one by one until the given promises are settled.
async function releaseUntilSettled(promises: Promise<unknown>[]): Promise<void> {
  const state = { isDone: false };
  const settled = (async (): Promise<void> => {
    await Promise.allSettled(promises);
    state.isDone = true;
  })();
  for (let turn = 0; turn < 1000 && !state.isDone; turn += 1) {
    stub.releases.shift()?.();
    await nextTurn();
  }
  await settled;
}

describe('PasswordHasher concurrency', () => {
  it('runs at most the allowed hashes at once and refuses beyond the queues', async () => {
    const { MAX_PARALLEL_HASHES, MAX_WAITING_HASHES, PasswordHasher } =
      await import('./password-hasher.js');
    const hasher = new PasswordHasher();
    stub.peak = 0;
    const signUps = Array.from({ length: 1 + MAX_WAITING_HASHES }, async () => {
      await hasher.hash('x');
    });
    const logins = Array.from({ length: 2 + MAX_WAITING_HASHES }, async () => {
      await hasher.verify('$argon2id$stub', 'x');
    });
    await nextTurn();

    await expect(hasher.hash('x')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(hasher.verify('$argon2id$stub', 'x')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await releaseUntilSettled([...signUps, ...logins]);

    expect(stub.peak).toBe(MAX_PARALLEL_HASHES);
  });

  it('keeps serving logins while a flood of sign-ups fills the sign-up queue', async () => {
    const { MAX_WAITING_HASHES, PasswordHasher } = await import('./password-hasher.js');
    const hasher = new PasswordHasher();
    const signUps = Array.from({ length: 1 + MAX_WAITING_HASHES }, async () => {
      await hasher.hash('x');
    });
    await nextTurn();
    await expect(hasher.hash('x')).rejects.toBeInstanceOf(ServiceUnavailableException);

    const login = hasher.verify('$argon2id$stub', 'x');
    await nextTurn();
    stub.releases.pop()?.();

    await expect(login).resolves.toBe(true);
    await releaseUntilSettled(signUps);
  });

  it('computes the dummy hash again after a first computation that failed', async () => {
    const { PasswordHasher } = await import('./password-hasher.js');
    const hasher = new PasswordHasher();
    stub.failNextHash = true;

    await expect(hasher.onModuleInit()).rejects.toThrow('hash failed');
    const retry = hasher.onModuleInit();
    await nextTurn();
    stub.releases.shift()?.();

    await expect(retry).resolves.toBeUndefined();
  });

  it('shares one dummy hash between concurrent first calls', async () => {
    const { PasswordHasher } = await import('./password-hasher.js');
    const hasher = new PasswordHasher();
    stub.hashCalls = 0;

    const calls = Promise.all([
      hasher.verifyDummy('a'),
      hasher.verifyDummy('b'),
      hasher.onModuleInit(),
    ]);
    await releaseUntilSettled([calls]);

    expect(stub.hashCalls).toBe(1);
  });
});
