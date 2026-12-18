import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { ENVIRONMENT } from './config/environment';
import { DatabaseService } from './database/database.service';
import { FilesModule } from './files/files.module';
import { RateLimitModule } from './http/rate-limit.module';
import { AvatarFilePolicy } from './profile/avatar-file.policy';
import { ProfileModule } from './profile/profile.module';

import type { Environment } from './config/environment';
import type { DynamicModule } from '@nestjs/common';

@Module({})
export class AppModule {
  // The environment is validated in main.ts before the module is built.
  public static forRoot(environment: Environment): DynamicModule {
    // Exported: the modules that attach files (ProfileModule...) get FileStorageService.
    const files = FilesModule.forRoot(environment.filesDirectory, [AvatarFilePolicy]);
    return {
      module: this,
      // Global: the feature modules (AuthModule...) get the environment and DatabaseService.
      global: true,
      imports: [
        RateLimitModule.forRoot(environment.rateLimit),
        files,
        AuthModule.forRoot(environment.jwtSecret),
        ProfileModule,
      ],
      controllers: [AppController],
      providers: [{ provide: ENVIRONMENT, useValue: environment }, DatabaseService],
      exports: [ENVIRONMENT, DatabaseService, files],
    };
  }
}
