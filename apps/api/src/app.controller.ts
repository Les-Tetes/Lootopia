import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';

import { Public } from './auth/public.decorator';
import { PrismaService } from './prisma/prisma.service';

export interface HealthStatus {
  status: 'ok';
  database: 'up';
}

// Served at /health, outside the /api/v1 prefix (see configure-app.ts).
@Controller()
export class AppController {
  public constructor(private readonly prisma: PrismaService) {}

  // 200 when the database answers, 503 otherwise (specification § 8.9).
  @Public()
  @Get('health')
  public async getHealth(): Promise<HealthStatus> {
    if (!(await this.prisma.isDatabaseReachable())) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        detail: 'The database is unreachable.',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
