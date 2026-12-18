import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerStorage } from '@nestjs/throttler';

import { PrismaService } from '../prisma/prisma.service';

import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { LoginThrottle } from './login-throttle';
import { PasswordHasher } from './password-hasher';
import { AccessTokenService, accessTokenJwtOptions } from './session-tokens';

import type { DynamicModule } from '@nestjs/common';

// Sign-up, login and the authentication guard of every route (deny by default, see @Public()).
// Needs PrismaService, exported by the global AppModule, and the in-memory counters of the global
// ThrottlerModule (see RateLimitModule).
@Module({})
export class AuthModule {
  public static forRoot(jwtSecret: string): DynamicModule {
    return {
      module: this,
      imports: [JwtModule.register(accessTokenJwtOptions(jwtSecret))],
      controllers: [AuthController],
      providers: [
        AuthService,
        PasswordHasher,
        AccessTokenService,
        {
          provide: LoginThrottle,
          inject: [PrismaService, ThrottlerStorage],
          useFactory: (prisma: PrismaService, ipCounters: ThrottlerStorage): LoginThrottle =>
            new LoginThrottle(prisma, jwtSecret, ipCounters),
        },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    };
  }
}
