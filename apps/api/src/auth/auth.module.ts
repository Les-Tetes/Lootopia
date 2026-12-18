import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerStorage } from '@nestjs/throttler';

import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { LoginThrottle } from './login-throttle';
import { LoginThrottleRepository } from './login-throttle.repository';
import { PasswordHasher } from './password-hasher';
import { AccessTokenService, accessTokenJwtOptions } from './session-tokens';

import type { DynamicModule } from '@nestjs/common';

// Sign-up, login and the authentication guard of every route (deny by default, see @Public()).
// Needs DatabaseService, exported by the global AppModule, and the in-memory counters of the global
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
        AuthRepository,
        PasswordHasher,
        AccessTokenService,
        LoginThrottleRepository,
        {
          provide: LoginThrottle,
          inject: [LoginThrottleRepository, ThrottlerStorage],
          useFactory: (
            repository: LoginThrottleRepository,
            ipCounters: ThrottlerStorage,
          ): LoginThrottle => new LoginThrottle(repository, jwtSecret, ipCounters),
        },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    };
  }
}
