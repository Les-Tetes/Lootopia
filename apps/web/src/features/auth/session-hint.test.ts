import { afterEach, describe, expect, it } from '@jest/globals';

import { clearSessionHint, hasSessionHint, markSessionHint } from './session-hint';

const store = new Map<string, string>();
const working = {
  getItem: (key: string): string | null => store.get(key) ?? null,
  setItem: (key: string, value: string): Map<string, string> => store.set(key, value),
  removeItem: (key: string): boolean => store.delete(key),
};
const blocked = {
  getItem: (): never => {
    throw new Error('blocked');
  },
  setItem: (): never => {
    throw new Error('blocked');
  },
  removeItem: (): never => {
    throw new Error('blocked');
  },
};

function setStorage(value: unknown): void {
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true });
}

afterEach(() => {
  store.clear();
});

describe('session hint', () => {
  it('hasSessionHint_markedThenCleared_followsTheFlag', () => {
    setStorage(working);

    expect(hasSessionHint()).toBe(false);
    markSessionHint();
    expect(hasSessionHint()).toBe(true);
    clearSessionHint();
    expect(hasSessionHint()).toBe(false);
  });

  it('hasSessionHint_storageBlocked_returnsFalseWithoutThrowing', () => {
    setStorage(blocked);

    expect(() => {
      markSessionHint();
      clearSessionHint();
    }).not.toThrow();
    expect(hasSessionHint()).toBe(false);
  });
});
