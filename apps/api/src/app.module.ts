import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { ENVIRONMENT } from './config/environment';
import { FilesModule } from './files/files.module';
import { RateLimitModule } from './http/rate-limit.module';
import {
  DEFAULT_JOB_QUEUE_SCHEMA,
  JOB_QUEUE_SCHEMA,
  JobQueueService,
} from './jobs/job-queue.service';
import { DEFAULT_MAIL_RETRY_POLICY, MAIL_RETRY_POLICY, MailService } from './mail/mail.service';
import { PrismaService } from './prisma/prisma.service';

import type { Environment } from './config/environment';
import type { DynamicModule } from '@nestjs/common';

@Module({})
export class AppModule {
  // The environment is validated in main.ts before the module is built.
  public static forRoot(environment: Environment): DynamicModule {
    return {
      module: this,
      // Global: the feature modules (AuthModule...) get the environment and PrismaService.
      global: true,
      imports: [
        RateLimitModule.forRoot(environment.rateLimit),
        FilesModule.forRoot(environment.filesDirectory),
        AuthModule.forRoot(environment.jwtSecret),
      ],
      controllers: [AppController],
      providers: [
        { provide: ENVIRONMENT, useValue: environment },
        PrismaService,
        { provide: JOB_QUEUE_SCHEMA, useValue: DEFAULT_JOB_QUEUE_SCHEMA },
        JobQueueService,
        { provide: MAIL_RETRY_POLICY, useValue: DEFAULT_MAIL_RETRY_POLICY },
        MailService,
      ],
      exports: [ENVIRONMENT, PrismaService],
    };
  }
}
