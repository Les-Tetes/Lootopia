import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { ENVIRONMENT } from './config/environment';
import { FilesModule } from './files/files.module';
import { RateLimitModule } from './http/rate-limit.module';
import { PrismaService } from './prisma/prisma.service';

import type { Environment } from './config/environment';
import type { DynamicModule } from '@nestjs/common';

@Module({})
export class AppModule {
  // The environment is validated in main.ts before the module is built.
  public static forRoot(environment: Environment): DynamicModule {
    return {
      module: this,
      imports: [
        RateLimitModule.forRoot(environment.rateLimit),
        FilesModule.forRoot(environment.filesDirectory),
      ],
      controllers: [AppController],
      providers: [{ provide: ENVIRONMENT, useValue: environment }, PrismaService],
    };
  }
}
