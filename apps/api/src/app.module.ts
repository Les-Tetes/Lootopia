import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { ENVIRONMENT } from './config/environment';
import { DatabaseService } from './database/database.service';
import { FilesModule } from './files/files.module';
import { RateLimitModule } from './http/rate-limit.module';

import type { Environment } from './config/environment';
import type { DynamicModule } from '@nestjs/common';

@Module({})
export class AppModule {
  // The environment is validated in main.ts before the module is built.
  public static forRoot(environment: Environment): DynamicModule {
    return {
      module: this,
      // Global: the feature modules (AuthModule...) get the environment and DatabaseService.
      global: true,
      imports: [
        RateLimitModule.forRoot(environment.rateLimit),
        FilesModule.forRoot(environment.filesDirectory),
        AuthModule.forRoot(environment.jwtSecret),
      ],
      controllers: [AppController],
      providers: [{ provide: ENVIRONMENT, useValue: environment }, DatabaseService],
      exports: [ENVIRONMENT, DatabaseService],
    };
  }
}
