import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { Pool } from 'pg';

import { createTestEnvironment } from '../config/testing/test-environment';

import { DatabaseService } from './database.service';

import type { PoolClient } from 'pg';

// No connection is opened: the pool only connects on its first query, which is mocked here.
function createService(): DatabaseService {
  return new DatabaseService(
    createTestEnvironment({ databaseUrl: 'postgresql://user:password@localhost:5432/test' }),
  );
}

// pg declares callback overloads of these methods: the spy is typed on their promise form.
function mockPoolMethod<T>(method: 'connect' | 'query', result: T): jest.Mock<() => Promise<T>> {
  const spy = jest.spyOn(Pool.prototype, method) as unknown as jest.Mock<() => Promise<T>>;
  spy.mockResolvedValue(result);
  return spy;
}

// A pool connection that records its statements; `failOn` makes one statement throw.
function fakeClient(failOn?: string): {
  client: PoolClient;
  statements: string[];
  release: jest.Mock;
} {
  const statements: string[] = [];
  const release = jest.fn();
  // The 'error' listeners of the client, as an EventEmitter keeps them.
  const errorListeners = new Set<(error: Error) => void>();
  const client = {
    on: (_event: string, listener: (error: Error) => void): void => {
      errorListeners.add(listener);
    },
    off: (_event: string, listener: (error: Error) => void): void => {
      errorListeners.delete(listener);
    },
    listenerCount: (): number => errorListeners.size,
    emit: (_event: string, error: Error): void => {
      for (const listener of errorListeners) {
        listener(error);
      }
    },
    query: jest.fn(async (text: string) => {
      statements.push(text);
      await (text === failOn ? Promise.reject(new Error(`${text} failed`)) : Promise.resolve());
      return { rows: [{ id: 'row-1' }] };
    }),
    release,
  } as unknown as PoolClient;
  mockPoolMethod('connect', client);
  return { client, statements, release };
}

// The health check queries its own pool, not the one of the requests.
function healthPoolOf(service: DatabaseService): Pool {
  return (service as unknown as { healthPool: Pool }).healthPool;
}

function spyOnHealthQuery(service: DatabaseService): jest.Mock<() => Promise<unknown>> {
  return jest.spyOn(healthPoolOf(service), 'query') as unknown as jest.Mock<() => Promise<unknown>>;
}

describe('DatabaseService health check', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('reports the database as reachable when a query answers', async () => {
    const service = createService();
    spyOnHealthQuery(service).mockResolvedValue([{ '?column?': 1 }]);

    await expect(service.isDatabaseReachable()).resolves.toBe(true);
  });

  it('reports the database as unreachable when the query fails', async () => {
    const service = createService();
    spyOnHealthQuery(service).mockRejectedValue(new Error('connection refused'));

    await expect(service.isDatabaseReachable()).resolves.toBe(false);
  });

  it('reports the database as unreachable when the query never answers', async () => {
    jest.useFakeTimers();
    const service = createService();
    spyOnHealthQuery(service).mockReturnValue(
      new Promise(() => {
        // Never settles: the database accepted the connection but does not answer.
      }),
    );

    const result = service.isDatabaseReachable();
    await jest.advanceTimersByTimeAsync(5000);

    await expect(result).resolves.toBe(false);
  });
});

describe('DatabaseService health check (sharing)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shares one query between concurrent health checks', async () => {
    const service = createService();
    const query = spyOnHealthQuery(service).mockResolvedValue([{ '?column?': 1 }]);

    const results = await Promise.all([
      service.isDatabaseReachable(),
      service.isDatabaseReachable(),
    ]);

    expect(results).toEqual([true, true]);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('constructor_poolSizeFromEnvironment_limitsThePoolAndKeepsIdleConnectionsOpen', async () => {
    const service = new DatabaseService(
      createTestEnvironment({
        databaseUrl: 'postgresql://user:password@localhost:5432/test',
        databasePoolMax: 4,
      }),
    );

    const { options } = (service as unknown as { pool: { options: Record<string, unknown> } }).pool;

    expect(options).toMatchObject({ max: 4, idleTimeoutMillis: 300_000, keepAlive: true });
    expect(healthPoolOf(service).options).toMatchObject({ max: 1 });
    await service.onModuleDestroy();
  });

  it('constructor_newConnection_setsTheSessionTimeoutsWithoutStartupParameters', async () => {
    const service = createService();
    const query = jest.fn<(text: string) => Promise<unknown>>().mockResolvedValue({});
    (service as unknown as { pool: Pool }).pool.emit('connect', { query });

    expect(query).toHaveBeenCalledWith(expect.stringContaining('SET statement_timeout = 10000'));
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('SET idle_in_transaction_session_timeout = 15000'),
    );
    const { options } = (service as unknown as { pool: { options: Record<string, unknown> } }).pool;
    expect(options).not.toHaveProperty('statement_timeout');
    await service.onModuleDestroy();
  });
});

describe('DatabaseService session settings', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('constructor_timeoutsNotApplied_logsOnlyTheErrorClass', async () => {
    const service = createService();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {
      // Silenced: the call itself is asserted.
    });
    const query = jest.fn(async () => {
      await Promise.resolve();
      throw new Error('secret-host refused');
    });

    (service as unknown as { pool: Pool }).pool.emit('connect', { query });
    await new Promise((resolve) => {
      setImmediate(resolve);
    });

    expect(warn).toHaveBeenCalledWith('Database session settings not applied (Error)');
    await service.onModuleDestroy();
  });

  it('closes the pool when the module is destroyed', async () => {
    const service = createService();
    // Nothing connected: ending the pool really happens, without a server.
    const end = jest.spyOn(Pool.prototype, 'end');

    await service.onModuleDestroy();

    // The pool of the requests and the one of the health check.
    expect(end).toHaveBeenCalledTimes(2);
  });
});

describe('DatabaseService.query', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('query_parameters_sendsThemApartFromTheTextAndReturnsTheRows', async () => {
    const poolQuery = mockPoolMethod('query', { rows: [{ id: 'row-1' }] });

    const rows = await createService().query('SELECT $1::text AS id', ["x'; DROP TABLE role; --"]);

    expect(rows).toEqual([{ id: 'row-1' }]);
    expect(poolQuery.mock.calls).toEqual([['SELECT $1::text AS id', ["x'; DROP TABLE role; --"]]]);
  });
});

describe('DatabaseService.transaction', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('transaction_workResolves_commitsAndReturnsItsResult', async () => {
    const { statements, release } = fakeClient();

    const result = await createService().transaction(async (transaction) => {
      await transaction.query('INSERT INTO role VALUES ($1, $2)', ['X', 'x']);
      return 'done';
    });

    expect(result).toBe('done');
    expect(statements).toEqual(['BEGIN', 'INSERT INTO role VALUES ($1, $2)', 'COMMIT']);
    expect(release).toHaveBeenCalledWith(undefined);
  });

  it('transaction_workThrows_rollsBackAndRethrows', async () => {
    const { statements, release } = fakeClient();

    const actual = createService().transaction(async (transaction) => {
      await transaction.query('INSERT INTO role VALUES ($1, $2)', ['X', 'x']);
      throw new Error('second write refused');
    });

    await expect(actual).rejects.toThrow('second write refused');
    expect(statements).toEqual(['BEGIN', 'INSERT INTO role VALUES ($1, $2)', 'ROLLBACK']);
    expect(release).toHaveBeenCalledWith(undefined);
  });

  it('transaction_rollbackFails_destroysTheConnectionAndRethrowsTheFirstError', async () => {
    const { release } = fakeClient('ROLLBACK');

    const actual = createService().transaction(async () => {
      await Promise.reject(new Error('write refused'));
    });

    await expect(actual).rejects.toThrow('write refused');
    expect(release).toHaveBeenCalledWith(new Error('ROLLBACK failed'));
  });
});

describe('DatabaseService.transaction: lost connection', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('transaction_connectionErrorEvent_isLoggedByClassAndDoesNotStopTheProcess', async () => {
    const { client } = fakeClient();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {
      // Silenced: the call itself is asserted.
    });

    await createService().transaction(async () => {
      // An EventEmitter without a listener throws on 'error': the listener keeps the process alive.
      expect(() =>
        client.emit('error', new Error('terminating connection (host db1)')),
      ).not.toThrow();
      await Promise.resolve();
    });

    expect(warn).toHaveBeenCalledWith('Database connection lost during a transaction (Error)');
  });

  it('transaction_finished_removesItsErrorListenerBeforeReleasingTheClient', async () => {
    const { client } = fakeClient();

    await createService().transaction(async () => {
      await Promise.resolve();
    });

    expect(client.listenerCount('error')).toBe(0);
  });
});

describe('DatabaseService health check logs', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs only the error class, once per outage', async () => {
    const service = createService();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {
      // Silenced: the call itself is asserted.
    });
    spyOnHealthQuery(service).mockRejectedValue(
      new Error('authentication failed for user "secret-user"'),
    );

    await service.isDatabaseReachable();
    await service.isDatabaseReachable();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('Database unreachable (Error)');
  });

  it('logs once when the database is reachable again', async () => {
    const service = createService();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {
      // Silenced: only the recovery log is asserted.
    });
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {
      // Silenced: the call itself is asserted.
    });
    const query = spyOnHealthQuery(service).mockRejectedValueOnce(new Error('down'));

    await service.isDatabaseReachable();
    query.mockResolvedValue([{ '?column?': 1 }]);
    await expect(service.isDatabaseReachable()).resolves.toBe(true);
    await service.isDatabaseReachable();

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('Database reachable again');
  });
});
