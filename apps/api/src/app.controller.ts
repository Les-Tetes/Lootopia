import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';

import { PrismaService } from './prisma/prisma.service';

export interface HealthStatus {
  status: 'ok';
  database: 'up';
}

// Served at /api/health, outside the /api/v1 prefix (see configure-app.ts).
@Controller('api')
export class AppController {
  public constructor(private readonly prisma: PrismaService) {}

  // 200 when the database answers, 503 otherwise (specification § 8.9).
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
