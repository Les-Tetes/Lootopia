import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
  UnauthorizedException,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ENVIRONMENT } from '../config/environment';

import { AuthBusyInterceptor } from './auth-busy.interceptor';
import { AuthService } from './auth.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { Public } from './public.decorator';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './refresh-cookie';

import type { Environment } from '../config/environment';
import type { OpenedSession } from './auth.service';
import type { CookieResponse } from './refresh-cookie';

const COOKIE_NOTE =
  'Sets the refresh token in the httpOnly cookie `refresh_token` (path /api/v1/auth, 30 days, Secure unless NODE_ENV is development or test).';

type AuthResponseBody = Omit<OpenedSession, 'refreshToken'>;

// CSRF (cahier § 8.3): a route that reads the cookie answers only the PWA. Browsers send Origin with
// every POST; a request without it (another client, an old browser) is refused too (fail closed).
function assertPwaOrigin(origin: string | undefined, pwaOrigin: string): void {
  if (origin !== pwaOrigin) {
    throw new ForbiddenException({
      code: 'ORIGIN_REFUSED',
      detail: 'This request must come from the application.',
    });
  }
}

@ApiTags('auth')
@ApiServiceUnavailableResponse({
  description: 'AUTH_BUSY: too many passwords are being checked, with Retry-After.',
})
@UseInterceptors(AuthBusyInterceptor)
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
  public async login(
    @Body() body: LoginDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<AuthResponseBody> {
    return this.sendSession(response, await this.auth.login(body, userAgent));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refresh_token')
  @ApiOperation({
    summary: 'Renew the session: new access token, new refresh token (RG-17).',
    description: `Reads the cookie \`refresh_token\`, replaces it (single use) and returns a new access token. A token already used closes its session. The \`Origin\` header must be the PWA origin. ${COOKIE_NOTE}`,
  })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({
    description:
      'UNAUTHENTICATED: no or unknown cookie, token already used (the session is then closed), session expired or revoked, account not active. The cookie is cleared.',
  })
  @ApiForbiddenResponse({
    description: 'ORIGIN_REFUSED: the `Origin` header is missing or is not the PWA origin.',
  })
  public async refresh(
    @Headers('origin') origin: string | undefined,
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<AuthResponseBody> {
    assertPwaOrigin(origin, this.environment.pwaOrigin);
    try {
      return this.sendSession(response, await this.auth.refresh(readRefreshCookie(cookieHeader)));
    } catch (error: unknown) {
      // The PWA must log in again: a cookie that no longer opens anything is removed.
      if (error instanceof UnauthorizedException) {
        clearRefreshCookie(response, this.environment.isRefreshCookieSecure);
      }
      throw error;
    }
  }
}
