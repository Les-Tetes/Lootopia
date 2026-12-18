import { describe, expect, it } from '@jest/globals';

import { maskEmail } from './mask-email';

describe('maskEmail', () => {
  it('keeps the first character and the top-level domain only', () => {
    expect(maskEmail('camille.martin@example.org')).toBe('c***@***.org');
  });

  it('masks a personal domain, which would identify the person', () => {
    expect(maskEmail('marie@marie-durand.fr')).toBe('m***@***.fr');
  });

  it('masks a domain without a dot entirely', () => {
    expect(maskEmail('admin@localhost')).toBe('a***@***');
  });

  it.each(['not-an-address', '@example.org'])('returns a fixed placeholder for %j', (value) => {
    expect(maskEmail(value)).toBe('***');
  });
});
