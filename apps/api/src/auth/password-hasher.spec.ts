import { describe, expect, it, jest } from '@jest/globals';

import { PasswordHasher } from './password-hasher';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('hashes with Argon2id and verifies the right password only', async () => {
    const stored = await hasher.hash('Correct-horse-1');

    expect(stored).toMatch(/^\$argon2id\$/u);
    await expect(hasher.verify(stored, 'Correct-horse-1')).resolves.toBe(true);
    await expect(hasher.verify(stored, 'Wrong-horse-1')).resolves.toBe(false);
  });

  it('counts an unreadable stored hash as a wrong password', async () => {
    await expect(hasher.verify('not-a-hash', 'anything')).resolves.toBe(false);
  });

  it('always answers false for the dummy check', async () => {
    await expect(hasher.verifyDummy('Correct-horse-1')).resolves.toBe(false);
  });

  it('shares one dummy hash between concurrent first calls', async () => {
    const fresh = new PasswordHasher();
    const hashSpy = jest.spyOn(fresh, 'hash');

    await Promise.all([fresh.verifyDummy('a'), fresh.verifyDummy('b'), fresh.onModuleInit()]);

    expect(hashSpy).toHaveBeenCalledTimes(1);
  });
});
