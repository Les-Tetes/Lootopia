import { describe, expect, it, jest } from '@jest/globals';

import { PrismaService } from './prisma.service';

// No connection is opened: the client only connects on its first query, which is mocked here.
function createService(): PrismaService {
  return new PrismaService({ port: 3000, databaseUrl: 'postgresql://user:password@localhost:5432/test' });
}

describe('PrismaService', () => {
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

  it('disconnects when the module is destroyed', async () => {
    const service = createService();
    const disconnect = jest.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleDestroy();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
