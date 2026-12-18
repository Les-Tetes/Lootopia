import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  Post,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ENVIRONMENT } from '../config/environment';

import { AuthService } from './auth.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { Public } from './public.decorator';
import { setRefreshCookie } from './refresh-cookie';
import { RetryAfterInterceptor } from './retry-after.interceptor';

import type { Environment } from '../config/environment';
import type { OpenedSession } from './auth.service';
import type { CookieResponse } from './refresh-cookie';

const COOKIE_NOTE =
  'Sets the refresh token in the httpOnly cookie `refresh_token` (path /api/v1/auth, 30 days, Secure unless NODE_ENV is development or test).';

type AuthResponseBody = Omit<OpenedSession, 'refreshToken'>;

@ApiTags('auth')
@ApiServiceUnavailableResponse({
  description: 'AUTH_BUSY: too many passwords are being checked, with Retry-After.',
})
@UseInterceptors(RetryAfterInterceptor)
@Controller('auth')
export class AuthController {
  public constructor(
    private readonly auth: AuthService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  // The refresh token goes in the cookie only, never in the body.
  private sendSession(response: CookieResponse, session: OpenedSession): AuthResponseBody {
    setRefreshCookie(response, session.refreshToken, this.environment.isRefreshCookieSecure);
    return { accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user };
  }

  // @Public() on each handler, not on the class: a later route of this controller stays protected.
  @Public()
  @Post('register')
  @ApiOperation({
    summary: 'Create a player account and open its session (CU1.1).',
    description: COOKIE_NOTE,
  })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiBadRequestResponse({
    description:
      'VALIDATION_FAILED: invalid field, missing password criteria (RG-01), terms or age not confirmed (RG-19), unknown field such as `role`.',
  })
  @ApiConflictResponse({
    description:
      'REGISTRATION_REFUSED (e-mail address not usable, without saying why) or NICKNAME_TAKEN.',
  })
  public async register(
    @Body() body: RegisterDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<AuthResponseBody> {
    return this.sendSession(response, await this.auth.register(body, userAgent));
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and open a session (CU1.2).', description: COOKIE_NOTE })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({
    description: 'INVALID_CREDENTIALS, whether the e-mail matches an account or not.',
  })
  @ApiForbiddenResponse({
    description:
      'ACCOUNT_SUSPENDED (with `reason` and `suspensionEndsAt`) or ACCOUNT_BANNED (with `reason`), after the password is verified (RG-13).',
  })
  @ApiTooManyRequestsResponse({
    description:
      'LOGIN_BLOCKED, with Retry-After: 5 failures for this e-mail and IP address (blocked 15 minutes), or 20 attempts in 15 minutes from this IP address (RG-18). Same answer whether the e-mail matches an account or not. TOO_MANY_REQUESTS: global rate limit.',
  })
  public async login(
    @Body() body: LoginDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<AuthResponseBody> {
    return this.sendSession(response, await this.auth.login(body, ip, userAgent));
  }
}
