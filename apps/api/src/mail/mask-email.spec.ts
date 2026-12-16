import { describe, expect, it } from '@jest/globals';

import { maskEmail } from './mask-email';

describe('maskEmail', () => {
  it('keeps the first character and the domain only', () => {
    expect(maskEmail('camille.martin@example.org')).toBe('c***@example.org');
  });

  it.each(['not-an-address', '@example.org'])('returns a fixed placeholder for %j', (value) => {
    expect(maskEmail(value)).toBe('***');
  });
});
