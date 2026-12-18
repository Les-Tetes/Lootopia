// Access to PostgreSQL (cahier § 8.1): one pg connection pool for the API, closed with the application.
// Every query is parameterized ($1, $2...): a value is never concatenated into the SQL text.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';

import { ENVIRONMENT } from '../config/environment';

import type { Environment } from '../config/environment';
import type { OnModuleDestroy } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';

// Fail fast when the database does not answer, instead of waiting forever.
const CONNECTION_TIMEOUT_MS = 5000;
const HEALTH_QUERY_TIMEOUT_MS = 5000;
// Pool limits: the server cancels a statement running too long, so a stuck query frees its connection.
const POOL_MAX_CONNECTIONS = 10;
const POOL_IDLE_TIMEOUT_MS = 30_000;
const STATEMENT_TIMEOUT_MS = 10_000;
// A transaction left open between two statements (a hung callback) is ended by the server too.
const IDLE_IN_TRANSACTION_TIMEOUT_MS = 15_000;

// What the repositories need: the pool itself, or the client of a transaction.
export interface Queryable {
  query: <Row extends QueryResultRow>(text: string, values?: readonly unknown[]) => Promise<Row[]>;
}

function queryable(client: PoolClient): Queryable {
  return {
    query: async <Row extends QueryResultRow>(
      text: string,
      values?: readonly unknown[],
    ): Promise<Row[]> => {
      const { rows } = await client.query<Row>(text, values as unknown[] | undefined);
      return rows;
    },
  };
}

@Injectable()
export class DatabaseService implements Queryable, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;
  // Concurrent health checks share one query, so they never hold more than one pool connection.
  private pendingHealthCheck: Promise<boolean> | undefined;
  // Only a change of state is logged, so a failing probe called in a loop cannot flood the logs.
  private lastHealthCheckSucceeded = true;

  public constructor(@Inject(ENVIRONMENT) environment: Environment) {
    this.pool = new Pool({
      connectionString: environment.databaseUrl,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      max: POOL_MAX_CONNECTIONS,
      idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
      statement_timeout: STATEMENT_TIMEOUT_MS,
      idle_in_transaction_session_timeout: IDLE_IN_TRANSACTION_TIMEOUT_MS,
    });
    // An idle connection dropped by the server is reported here; without a listener, the process stops.
    this.pool.on('error', (error) => {
      this.logger.warn(`Idle database connection lost (${error.name})`);
    });
  }

  private async checkDatabaseOnce(): Promise<boolean> {
    try {
      return await this.checkDatabase();
    } finally {
      this.pendingHealthCheck = undefined;
    }
  }

  private async checkDatabase(): Promise<boolean> {
    // The connection timeout does not cover a database that accepts connections but never answers.
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`No answer after ${String(HEALTH_QUERY_TIMEOUT_MS)} ms`));
      }, HEALTH_QUERY_TIMEOUT_MS);
    });
    try {
      await Promise.race([this.query('SELECT 1'), timeout]);
      if (!this.lastHealthCheckSucceeded) {
        this.logger.log('Database reachable again');
      }
      this.lastHealthCheckSucceeded = true;
      return true;
    } catch (error: unknown) {
      // Only the error class is logged: driver messages can name the host, user or database.
      if (this.lastHealthCheckSucceeded) {
        this.logger.warn(
          `Database unreachable (${error instanceof Error ? error.name : 'unknown error'})`,
        );
      }
      this.lastHealthCheckSucceeded = false;
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  public async query<Row extends QueryResultRow>(
    text: string,
    values?: readonly unknown[],
  ): Promise<Row[]> {
    const { rows } = await this.pool.query<Row>(text, values as unknown[] | undefined);
    return rows;
  }

  /*
  Runs the work in one transaction on one connection: committed if it resolves, rolled back if it
  throws. Keep it short: the rows it writes stay locked until the end. Do no other work inside it
  (hashing, files, HTTP): the server ends a session idle in a transaction for more than 15 s.
  */
  public async transaction<T>(work: (transaction: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    // A connection lost during the transaction emits 'error' on the client: without a listener the
    // process stops. The failing query rejects too, so the error is only logged (class, no message).
    const onClientError = (error: Error): void => {
      this.logger.warn(`Database connection lost during a transaction (${error.name})`);
    };
    client.on('error', onClientError);
    // A connection whose rollback failed is broken: it is destroyed instead of going back to the pool.
    let brokenConnection: Error | undefined;
    try {
      await client.query('BEGIN');
      const result = await work(queryable(client));
      await client.query('COMMIT');
      return result;
    } catch (error: unknown) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError: unknown) {
        brokenConnection =
          rollbackError instanceof Error ? rollbackError : new Error('ROLLBACK failed');
      }
      throw error;
    } finally {
      client.off('error', onClientError);
      client.release(brokenConnection);
    }
  }

  public async isDatabaseReachable(): Promise<boolean> {
    this.pendingHealthCheck ??= this.checkDatabaseOnce();
    return await this.pendingHealthCheck;
  }

  public async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
