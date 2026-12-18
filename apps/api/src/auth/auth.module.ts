import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { PasswordHasher } from './password-hasher';
import { AccessTokenService, accessTokenJwtOptions } from './session-tokens';

import type { DynamicModule } from '@nestjs/common';

// Sign-up, login and the authentication guard of every route (deny by default, see @Public()).
// Needs DatabaseService, exported by the global AppModule.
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
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    };
  }
}
