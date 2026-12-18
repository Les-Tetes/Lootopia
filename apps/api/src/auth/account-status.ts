// Can an account log in or use its session (RG-13)? A suspension ends at its end date; a suspension
// without an end date lasts until an administrator lifts it.
import { ForbiddenException } from '@nestjs/common';

// utilisateur.statut_compte (cahier § 7.5): English names in the code, French codes in the database.
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'ANONYMIZED';

const ACCOUNT_STATUS_BY_CODE = new Map<string, AccountStatus>([
  ['ACTIF', 'ACTIVE'],
  ['SUSPENDU', 'SUSPENDED'],
  ['BANNI', 'BANNED'],
  ['ANONYMISE', 'ANONYMIZED'],
]);

export function toAccountStatus(code: string): AccountStatus {
  // An unknown code is refused like a ban (fail closed).
  return ACCOUNT_STATUS_BY_CODE.get(code) ?? 'BANNED';
}

export interface AccountState {
  accountStatus: AccountStatus;
  suspensionEndsAt: Date | null;
  sanctionReason: string | null;
}

export function isSuspensionOver(
  account: Omit<AccountState, 'sanctionReason'>,
  now: Date,
): boolean {
  return account.suspensionEndsAt !== null && account.suspensionEndsAt.getTime() <= now.getTime();
}

export function isAccountActive(account: Omit<AccountState, 'sanctionReason'>, now: Date): boolean {
  switch (account.accountStatus) {
    case 'ACTIVE': {
      return true;
    }
    case 'SUSPENDED': {
      return isSuspensionOver(account, now);
    }
    case 'BANNED':
    case 'ANONYMIZED': {
      return false;
    }
  }
}

// 403 of a login with the right password on a suspended or banned account: the reason and, for a
// suspension, its end date (CU1.2, RG-13). Undefined when the account may log in.
export function sanctionError(account: AccountState, now: Date): ForbiddenException | undefined {
  if (isAccountActive(account, now)) {
    return undefined;
  }
  if (account.accountStatus === 'SUSPENDED') {
    return new ForbiddenException({
      code: 'ACCOUNT_SUSPENDED',
      detail: 'The account is suspended.',
      extensions: {
        reason: account.sanctionReason,
        suspensionEndsAt: account.suspensionEndsAt?.toISOString() ?? null,
      },
    });
  }
  return new ForbiddenException({
    code: 'ACCOUNT_BANNED',
    detail: 'The account is banned.',
    extensions: { reason: account.sanctionReason },
  });
}
