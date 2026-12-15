import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';

import { ENVIRONMENT } from '../config/environment';
import { PrismaClient } from '../generated/prisma/client';

import type { Environment } from '../config/environment';
import type { OnModuleDestroy } from '@nestjs/common';

// Fail fast when the database does not answer, instead of waiting forever.
const CONNECTION_TIMEOUT_MS = 5000;
const HEALTH_QUERY_TIMEOUT_MS = 5000;
// Pool limits: the server cancels a statement running too long, so a stuck query frees its connection.
const POOL_MAX_CONNECTIONS = 10;
const POOL_IDLE_TIMEOUT_MS = 30_000;
const STATEMENT_TIMEOUT_MS = 10_000;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  public constructor(@Inject(ENVIRONMENT) environment: Environment) {
    super({
      adapter: new PrismaPg({
        connectionString: environment.databaseUrl,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
        max: POOL_MAX_CONNECTIONS,
        idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
        statement_timeout: STATEMENT_TIMEOUT_MS,
      }),
    });
  }

  public async isDatabaseReachable(): Promise<boolean> {
    // The connection timeout does not cover a database that accepts connections but never answers.
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`No answer after ${String(HEALTH_QUERY_TIMEOUT_MS)} ms`));
      }, HEALTH_QUERY_TIMEOUT_MS);
    });
    try {
      await Promise.race([this.$queryRaw`SELECT 1`, timeout]);
      return true;
    } catch (error: unknown) {
      this.logger.warn(`Database unreachable: ${String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  public async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
