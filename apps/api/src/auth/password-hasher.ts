// Argon2id hashing of the passwords (RG-01), with the OWASP parameters: 19 MiB, 2 passes, 1 thread.
// @node-rs/argon2 uses Argon2id by default (the `Algorithm` const enum cannot be imported here).
import { randomUUID } from 'node:crypto';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

import { limitConcurrency } from '../files/image';

import type { OnModuleInit } from '@nestjs/common';

// The dummy hash must use the same options as the real ones: raising them later makes the stored
// hashes of old accounts cheaper than the dummy one, so re-hash them at login before doing it.
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

/*
Argon2 runs on the libuv thread pool (4 threads by default), shared with the file system, DNS and
the other async crypto. Measured with a flood of 200 hashes: file reads waited up to 1.3 s; with at
most 3 hashes at once one thread stays free and they wait under 3 ms, for the same time per login.
The queue is bounded: beyond it, the request is refused (503) rather than held.
*/
export const MAX_PARALLEL_HASHES = 3;
export const MAX_WAITING_HASHES = 100;

function passwordHashingBusy(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: 'AUTH_BUSY',
    detail: 'Too many sign-ins are being processed: try again in a moment.',
  });
}

const runHashing = limitConcurrency(MAX_PARALLEL_HASHES, MAX_WAITING_HASHES, passwordHashingBusy);

@Injectable()
export class PasswordHasher implements OnModuleInit {
  // Hash of a random value, checked when no account matches the e-mail: the answer then takes
  // as long as a wrong password (CU1.2, same apparent delay).
  // The promise, not the value: concurrent first calls share one computation.
  private dummyHash: Promise<string> | undefined;

  private async getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hash(randomUUID());
    return await this.dummyHash;
  }

  public async onModuleInit(): Promise<void> {
    await this.getDummyHash();
  }

  public async hash(password: string): Promise<string> {
    return await runHashing(async () => await hash(password, ARGON2_OPTIONS));
  }

  // A stored hash that cannot be read counts as a wrong password.
  public async verify(storedHash: string, password: string): Promise<boolean> {
    try {
      return await runHashing(async () => await verify(storedHash, password));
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
