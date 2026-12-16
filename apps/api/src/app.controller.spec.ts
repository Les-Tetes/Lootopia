import { describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';

import { AppController } from './app.controller';

import type { PrismaService } from './prisma/prisma.service';

function createController(isReachable: boolean): AppController {
  const prisma = {
    isDatabaseReachable: jest.fn<() => Promise<boolean>>().mockResolvedValue(isReachable),
  };
  return new AppController(prisma as unknown as PrismaService);
}

describe('AppController.getHealth', () => {
  it('returns ok when the database is reachable', async () => {
    await expect(createController(true).getHealth()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('throws a 503 error when the database is unreachable', async () => {
    await expect(createController(false).getHealth()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
