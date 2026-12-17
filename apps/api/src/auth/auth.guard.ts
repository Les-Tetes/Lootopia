// Authentication of every protected route (RG-17, cahier § 8.3): a valid access token, a session
// that is neither revoked nor expired, and an active account; otherwise 401.
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { PrismaService } from '../prisma/prisma.service';

import { isAccountActive } from './account-status';
import { PUBLIC_ROUTE_KEY } from './public.decorator';
import { AccessTokenService } from './session-tokens';

import type { CanActivate, ExecutionContext } from '@nestjs/common';

// Set on the request for the controllers: who calls, with which roles and session.
export interface AuthenticatedUser {
  id: string;
  roles: string[];
  sessionId: string;
}

interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

// The scheme is case-insensitive (RFC 9110 § 11.1).
const BEARER_HEADER = /^bearer +(\S+)\s*$/iu;
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu;

// One answer for every failure: the client only learns that it must log in again.
function unauthenticated(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'UNAUTHENTICATED',
    detail: 'A valid session is required.',
  });
}

function readBearerToken(request: AuthenticatedRequest): string | undefined {
  const header = request.headers['authorization'];
  return typeof header === 'string' ? BEARER_HEADER.exec(header)?.[1] : undefined;
}

@Injectable()
export class AuthGuard implements CanActivate {
  public constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    private readonly prisma: PrismaService,
  ) {}

  /*
  The caller of a valid session, or undefined. One query by primary key: the session and the status
  of its account.
  */
  private async authenticate(
    request: AuthenticatedRequest,
  ): Promise<AuthenticatedUser | undefined> {
    const token = readBearerToken(request);
    const claims = token === undefined ? undefined : await this.accessTokens.verify(token);
    if (claims === undefined || !UUID.test(claims.sid)) {
      return undefined;
    }
    const session = await this.prisma.session.findUnique({
      where: { id: claims.sid },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { accountStatus: true, suspensionEndsAt: true } },
      },
    });
    const now = new Date();
    const isValid =
      session?.userId === claims.sub &&
      session.revokedAt === null &&
      session.expiresAt.getTime() > now.getTime() &&
      isAccountActive(session.user, now);
    return isValid ? { id: claims.sub, roles: claims.roles, sessionId: claims.sid } : undefined;
  }

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (isPublic === true && readBearerToken(request) === undefined) {
      return true;
    }
    // A public route still learns who calls when a valid token is sent (file access policies), but
    // never refuses the request.
    const user = await this.authenticate(request);
    if (user !== undefined) {
      request.user = user;
    } else if (isPublic !== true) {
      throw unauthenticated();
    }
    return true;
  }
}
