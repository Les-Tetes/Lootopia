// Argon2id hashing of the passwords (RG-01), with the OWASP parameters: 19 MiB, 2 passes, 1 thread.
// @node-rs/argon2 uses Argon2id by default (the `Algorithm` const enum cannot be imported here).
import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

import type { OnModuleInit } from '@nestjs/common';

const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class PasswordHasher implements OnModuleInit {
  // Hash of a random value, checked when no account matches the e-mail: the answer then takes
  // as long as a wrong password (CU1.2, same apparent delay).
  private dummyHash: string | undefined;

  private async getDummyHash(): Promise<string> {
    this.dummyHash ??= await this.hash(randomUUID());
    return this.dummyHash;
  }

  public async onModuleInit(): Promise<void> {
    await this.getDummyHash();
  }

  public async hash(password: string): Promise<string> {
    return await hash(password, ARGON2_OPTIONS);
  }

  // A stored hash that cannot be read counts as a wrong password.
  public async verify(storedHash: string, password: string): Promise<boolean> {
    try {
      return await verify(storedHash, password);
    } catch {
      return false;
    }
  }

  // Same work as verify(), always false.
  public async verifyDummy(password: string): Promise<false> {
    await this.verify(await this.getDummyHash(), password);
    return false;
  }
}
