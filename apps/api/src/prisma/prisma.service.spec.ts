import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';

import { PrismaService } from './prisma.service';

// No connection is opened: the client only connects on its first query, which is mocked here.
function createService(): PrismaService {
  return new PrismaService({
    port: 3000,
    databaseUrl: 'postgresql://user:password@localhost:5432/test',
    isApiDocumentationServed: false,
    filesDirectory: 'unused',
    jwtSecret: 'test-secret-of-at-least-32-chars!',
    isRefreshCookieSecure: false,
  });
}

describe('PrismaService', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('reports the database as reachable when a query answers', async () => {
    const service = createService();
    jest.spyOn(service, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);

    await expect(service.isDatabaseReachable()).resolves.toBe(true);
  });

  it('reports the database as unreachable when the query fails', async () => {
    const service = createService();
    jest.spyOn(service, '$queryRaw').mockRejectedValue(new Error('connection refused'));

    await expect(service.isDatabaseReachable()).resolves.toBe(false);
  });

  it('reports the database as unreachable when the query never answers', async () => {
    jest.useFakeTimers();
    const service = createService();
    jest.spyOn(service, '$queryRaw').mockReturnValue(
      new Promise(() => {
        // Never settles: the database accepted the connection but does not answer.
      }) as never,
    );

    const result = service.isDatabaseReachable();
    await jest.advanceTimersByTimeAsync(5000);

    await expect(result).resolves.toBe(false);
  });

  it('shares one query between concurrent health checks', async () => {
    const service = createService();
    const query = jest.spyOn(service, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);

    const results = await Promise.all([
      service.isDatabaseReachable(),
      service.isDatabaseReachable(),
    ]);

    expect(results).toEqual([true, true]);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('disconnects when the module is destroyed', async () => {
    const service = createService();
    const disconnect = jest.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleDestroy();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});

describe('PrismaService health check logs', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs only the error class, once per outage', async () => {
    const service = createService();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {
      // Silenced: the call itself is asserted.
    });
    jest
      .spyOn(service, '$queryRaw')
      .mockRejectedValue(new Error('authentication failed for user "secret-user"'));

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
    const query = jest.spyOn(service, '$queryRaw').mockRejectedValueOnce(new Error('down'));

    await service.isDatabaseReachable();
    query.mockResolvedValue([{ '?column?': 1 }]);
    await expect(service.isDatabaseReachable()).resolves.toBe(true);
    await service.isDatabaseReachable();

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('Database reachable again');
  });
});
