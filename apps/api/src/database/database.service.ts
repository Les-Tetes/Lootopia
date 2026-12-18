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
// An idle connection stays open 5 minutes: opening one (TCP + authentication) took about 9 ms against
// 0.7 ms for a query on an open one (measured, p001-082-db-measures.md), paid by the first request after a lull.
const POOL_IDLE_TIMEOUT_MS = 300_000;
// Pool limits: the server cancels a statement running too long, so a stuck query frees its connection.
const STATEMENT_TIMEOUT_MS = 10_000;
// A transaction left open between two statements (a hung callback) is ended by the server too.
const IDLE_IN_TRANSACTION_TIMEOUT_MS = 15_000;
// Set when a connection opens (not as startup parameters, which a connection pooler such as PgBouncer
// refuses unless told to ignore them).
const SESSION_SETTINGS = `SET statement_timeout = ${String(STATEMENT_TIMEOUT_MS)};
SET idle_in_transaction_session_timeout = ${String(IDLE_IN_TRANSACTION_TIMEOUT_MS)}`;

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
  // The health check has its own single connection: a pool saturated by slow queries must not fail
  // the probe (the platform would restart a busy but healthy instance), and a probe that times out
  // cannot take a connection from the requests.
  private readonly healthPool: Pool;
  // Concurrent health checks share one query, so they never hold more than one pool connection.
  private pendingHealthCheck: Promise<boolean> | undefined;
  // Only a change of state is logged, so a failing probe called in a loop cannot flood the logs.
  private lastHealthCheckSucceeded = true;

  public constructor(@Inject(ENVIRONMENT) environment: Environment) {
    this.pool = this.createPool(environment.databaseUrl, environment.databasePoolMax);
    this.healthPool = this.createPool(environment.databaseUrl, 1);
  }

  private createPool(connectionString: string, max: number): Pool {
    const pool = new Pool({
      connectionString,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      max,
      idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
      // Detects a connection silently dropped by a firewall, instead of failing on the next query.
      keepAlive: true,
    });
    // An idle connection dropped by the server is reported here; without a listener, the process stops.
    pool.on('error', (error) => {
      this.logger.warn(`Idle database connection lost (${error.name})`);
    });
    // Queued on the connection: runs before the first query that asked for it.
    pool.on('connect', (client) => {
      void this.applySessionSettings(client);
    });
    return pool;
  }

  private async applySessionSettings(client: PoolClient): Promise<void> {
    try {
      await client.query(SESSION_SETTINGS);
    } catch (error: unknown) {
      this.logger.warn(
        `Database session settings not applied (${error instanceof Error ? error.name : 'unknown error'})`,
      );
    }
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
      await Promise.race([this.healthPool.query('SELECT 1'), timeout]);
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
    await Promise.all([this.pool.end(), this.healthPool.end()]);
  }
}
