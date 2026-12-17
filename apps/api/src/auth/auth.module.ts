import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { PasswordHasher } from './password-hasher';
import { ACCESS_TOKEN_LIFETIME_SECONDS, AccessTokenService } from './session-tokens';

import type { DynamicModule } from '@nestjs/common';

// Sign-up, login and the authentication guard of every route (deny by default, see @Public()).
// Needs PrismaService, exported by the global AppModule.
@Module({})
export class AuthModule {
  public static forRoot(jwtSecret: string): DynamicModule {
    return {
      module: this,
      imports: [
        JwtModule.register({
          secret: jwtSecret,
          // The algorithm is fixed on both sides: a token signed otherwise (or `none`) is refused.
          signOptions: { algorithm: 'HS256', expiresIn: ACCESS_TOKEN_LIFETIME_SECONDS },
          verifyOptions: { algorithms: ['HS256'] },
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        PasswordHasher,
        AccessTokenService,
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    };
  }
}
