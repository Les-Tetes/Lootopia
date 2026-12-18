import { describe, expect, it } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';

import { isAccountActive, sanctionError } from './account-status';

const NOW = new Date('2026-12-17T10:00:00.000Z');
const LATER = new Date('2026-12-24T10:00:00.000Z');
const EARLIER = new Date('2026-12-10T10:00:00.000Z');

describe('isAccountActive (RG-13)', () => {
  it('isAccountActive_active_returnsTrue', () => {
    expect(isAccountActive({ accountStatus: 'ACTIVE', suspensionEndsAt: null }, NOW)).toBe(true);
  });

  it('isAccountActive_suspensionNotOver_returnsFalse', () => {
    expect(isAccountActive({ accountStatus: 'SUSPENDED', suspensionEndsAt: LATER }, NOW)).toBe(
      false,
    );
  });

  it('isAccountActive_suspensionOver_returnsTrue', () => {
    expect(isAccountActive({ accountStatus: 'SUSPENDED', suspensionEndsAt: EARLIER }, NOW)).toBe(
      true,
    );
  });

  it('isAccountActive_suspensionWithoutEndDate_returnsFalse', () => {
    expect(isAccountActive({ accountStatus: 'SUSPENDED', suspensionEndsAt: null }, NOW)).toBe(
      false,
    );
  });

  it.each(['BANNED', 'ANONYMIZED'] as const)('isAccountActive_%s_returnsFalse', (accountStatus) => {
    expect(isAccountActive({ accountStatus, suspensionEndsAt: null }, NOW)).toBe(false);
  });
});

describe('sanctionError', () => {
  it('sanctionError_active_returnsUndefined', () => {
    expect(
      sanctionError({ accountStatus: 'ACTIVE', suspensionEndsAt: null, sanctionReason: null }, NOW),
    ).toBeUndefined();
  });

  it('sanctionError_suspended_returnsReasonAndEndDate', () => {
    const error = sanctionError(
      { accountStatus: 'SUSPENDED', suspensionEndsAt: LATER, sanctionReason: 'Spam' },
      NOW,
    );

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error?.getResponse()).toEqual({
      code: 'ACCOUNT_SUSPENDED',
      detail: 'The account is suspended.',
      extensions: { reason: 'Spam', suspensionEndsAt: LATER.toISOString() },
    });
  });

  it('sanctionError_banned_returnsReason', () => {
    const error = sanctionError(
      { accountStatus: 'BANNED', suspensionEndsAt: null, sanctionReason: 'Cheating' },
      NOW,
    );

    expect(error?.getResponse()).toEqual({
      code: 'ACCOUNT_BANNED',
      detail: 'The account is banned.',
      extensions: { reason: 'Cheating' },
    });
  });
});
