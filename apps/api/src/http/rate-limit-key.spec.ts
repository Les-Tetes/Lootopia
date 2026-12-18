import { describe, expect, it } from '@jest/globals';

import { rateLimitKey } from './rate-limit-key';

describe('rateLimitKey', () => {
  it('does not keep the client IP address in clear', () => {
    const key = rateLimitKey('default', '203.0.113.1');

    expect(key).toMatch(/^[0-9a-f]{64}$/u);
    expect(key).not.toContain('203.0.113.1');
  });

  it('gives the same key to the same client', () => {
    expect(rateLimitKey('default', '203.0.113.1')).toBe(rateLimitKey('default', '203.0.113.1'));
  });

  it('gives another key to another client', () => {
    expect(rateLimitKey('default', '203.0.113.1')).not.toBe(rateLimitKey('default', '203.0.113.2'));
  });
});
