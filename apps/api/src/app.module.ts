import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { ENVIRONMENT } from './config/environment';
import { PrismaService } from './prisma/prisma.service';

import type { Environment } from './config/environment';
import type { DynamicModule } from '@nestjs/common';

@Module({})
export class AppModule {
  // The environment is validated in main.ts before the module is built.
  public static forRoot(environment: Environment): DynamicModule {
    return {
      module: this,
      controllers: [AppController],
      providers: [{ provide: ENVIRONMENT, useValue: environment }, PrismaService],
    };
  }
}
