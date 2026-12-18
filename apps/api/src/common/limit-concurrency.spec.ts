import { once } from 'node:events';

import { describe, expect, it } from '@jest/globals';

import { limitConcurrency } from './limit-concurrency';

async function flushPromises(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
}

async function failingTask(): Promise<never> {
  await flushPromises();
  throw new Error('decode failed');
}

function queueFull(): Error {
  return new Error('queue full');
}

async function succeedingTask(): Promise<string> {
  await flushPromises();
  return 'next';
}

describe('limitConcurrency', () => {
  it('runs at most the given number of tasks at once, the next ones in their order of arrival', async () => {
    const run = limitConcurrency(2, 2, queueFull);
    // Task n ends when the event `end-n` is emitted.
    const ends = new EventTarget();
    const started: number[] = [];
    const results = [0, 1, 2, 3].map(
      async (index) =>
        await run(async () => {
          started.push(index);
          await once(ends, `end-${String(index)}`);
          return index;
        }),
    );

    await flushPromises();
    expect(started).toEqual([0, 1]);

    ends.dispatchEvent(new Event('end-1'));
    await flushPromises();
    expect(started).toEqual([0, 1, 2]);

    ends.dispatchEvent(new Event('end-0'));
    ends.dispatchEvent(new Event('end-2'));
    await flushPromises();
    ends.dispatchEvent(new Event('end-3'));
    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2, 3]);
  });

  it('frees the slot of a task that fails', async () => {
    const run = limitConcurrency(1, 0, queueFull);

    await expect(run(failingTask)).rejects.toThrow('decode failed');
    await expect(run(succeedingTask)).resolves.toBe('next');
  });

  it('refuses a task at once when the waiting list is full, and accepts one again once a place is free', async () => {
    const run = limitConcurrency(1, 1, queueFull);
    const ends = new EventTarget();
    const first = run(async () => {
      await once(ends, 'end');
      return 'first';
    });
    const second = run(succeedingTask);

    await expect(run(succeedingTask)).rejects.toThrow('queue full');
    ends.dispatchEvent(new Event('end'));
    await expect(Promise.all([first, second])).resolves.toEqual(['first', 'next']);
    await expect(run(succeedingTask)).resolves.toBe('next');
  });
});
