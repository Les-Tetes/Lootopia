// The Argon2 calls are replaced by stubs that wait, to count how many run at once.
import { describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';

const stub = { running: 0, peak: 0, releases: [] as (() => void)[] };

jest.unstable_mockModule('@node-rs/argon2', () => ({
  hash: async (): Promise<string> => {
    stub.running += 1;
    stub.peak = Math.max(stub.peak, stub.running);
    await new Promise<void>((resolve) => {
      stub.releases.push(resolve);
    });
    stub.running -= 1;
    return '$argon2id$stub';
  },
  verify: async (): Promise<boolean> => {
    await nextTurn();
    return true;
  },
}));

async function nextTurn(): Promise<void> {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

describe('PasswordHasher concurrency', () => {
  it('runs at most the allowed hashes at once and refuses beyond the queue', async () => {
    const { MAX_PARALLEL_HASHES, MAX_WAITING_HASHES, PasswordHasher } =
      await import('./password-hasher.js');
    const hasher = new PasswordHasher();
    const accepted = Array.from({ length: MAX_PARALLEL_HASHES + MAX_WAITING_HASHES }, async () => {
      await hasher.hash('x');
    });

    await expect(hasher.hash('x')).rejects.toBeInstanceOf(ServiceUnavailableException);

    // Ends the hashes one by one: each end lets the next waiting one start.
    const settled = Promise.all(accepted);
    const state = { isDone: false };
    void settled.then(() => {
      state.isDone = true;
    });
    for (let turn = 0; turn < 1000 && !state.isDone; turn += 1) {
      stub.releases.shift()?.();
      await nextTurn();
    }
    await settled;

    expect(stub.peak).toBe(MAX_PARALLEL_HASHES);
  });
});
