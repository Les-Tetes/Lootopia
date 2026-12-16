import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';

import { PrismaService } from './prisma/prisma.service';

export interface HealthStatus {
  status: 'ok';
  database: 'up';
}

@Controller()
export class AppController {
  public constructor(private readonly prisma: PrismaService) {}

  // 200 when the database answers, 503 otherwise (specification § 8.9).
  @Get('health')
  public async getHealth(): Promise<HealthStatus> {
    if (!(await this.prisma.isDatabaseReachable())) {
      throw new ServiceUnavailableException({ status: 'error', database: 'down' });
    }
    return { status: 'ok', database: 'up' };
  }
}
