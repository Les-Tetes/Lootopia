// Argon2id hashing of the passwords (RG-01), with the OWASP parameters: 19 MiB, 2 passes, 1 thread.
// @node-rs/argon2 uses Argon2id by default (the `Algorithm` const enum cannot be imported here).
import { randomUUID } from 'node:crypto';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

import { limitConcurrency } from '../common/limit-concurrency';

import { AUTH_BUSY_CODE } from './retry-after.interceptor';

import type { OnModuleInit } from '@nestjs/common';

// The dummy hash must use the same options as the real ones: raising them later makes the stored
// hashes of old accounts cheaper than the dummy one, so re-hash them at login before doing it.
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

/*
Argon2 runs on the libuv thread pool (4 threads by default), shared with the file system, DNS and
the other async crypto. Measured with a flood of 200 hashes: file reads waited up to 1.3 s; with at
most 3 hashes at once one thread stays free and they wait under 3 ms, for the same time per login.
The queues are bounded: beyond them, the request is refused (503) rather than held.
Sign-up and login have their own slots and queue (1 + 2 = 3 at once): a flood of anonymous sign-ups
fills the sign-up queue only, and logins keep being served.
*/
export const MAX_PARALLEL_HASHES = 3;
export const MAX_PARALLEL_SIGN_UPS = 1;
export const MAX_PARALLEL_LOGINS = MAX_PARALLEL_HASHES - MAX_PARALLEL_SIGN_UPS;
export const MAX_WAITING_HASHES = 100;

function passwordHashingBusy(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: AUTH_BUSY_CODE,
    detail: 'Too many sign-ins are being processed: try again in a moment.',
  });
}

const runSignUpHashing = limitConcurrency(
  MAX_PARALLEL_SIGN_UPS,
  MAX_WAITING_HASHES,
  passwordHashingBusy,
);
const runLoginHashing = limitConcurrency(
  MAX_PARALLEL_LOGINS,
  MAX_WAITING_HASHES,
  passwordHashingBusy,
);

@Injectable()
export class PasswordHasher implements OnModuleInit {
  // Hash of a random value, checked when no account matches the e-mail: the answer then takes
  // as long as a wrong password (CU1.2, same apparent delay).
  // The promise, not the value: concurrent first calls share one computation.
  private dummyHash: Promise<string> | undefined;

  private async getDummyHash(): Promise<string> {
    this.dummyHash ??= runLoginHashing(async () => await hash(randomUUID(), ARGON2_OPTIONS));
    try {
      return await this.dummyHash;
    } catch (error) {
      // A refused or failed first computation is not kept: the next login computes it again.
      this.dummyHash = undefined;
      throw error;
    }
  }

  public async onModuleInit(): Promise<void> {
    await this.getDummyHash();
  }

  public async hash(password: string): Promise<string> {
    return await runSignUpHashing(async () => await hash(password, ARGON2_OPTIONS));
  }

  // A stored hash that cannot be read counts as a wrong password.
  public async verify(storedHash: string, password: string): Promise<boolean> {
    try {
      return await runLoginHashing(async () => await verify(storedHash, password));
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      return false;
    }
  }

  // Same work as verify(), always false.
  public async verifyDummy(password: string): Promise<false> {
    await this.verify(await this.getDummyHash(), password);
    return false;
  }
}
