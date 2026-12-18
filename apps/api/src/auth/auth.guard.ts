// Authentication and roles of every route (RG-17, cahier § 4.3, § 8.3), deny by default: a valid
// access token, a session that is neither revoked nor expired, and an active account, otherwise 401;
// then the minimum role the route asks for with @MinRole(), read from the access token, otherwise 403.
import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { isAccountActive } from './account-status';
import { AuthRepository } from './auth.repository';
import { PUBLIC_ROUTE_KEY } from './public.decorator';
import { hasMinimumRole } from './roles';
import { minimumRoles } from './roles.decorator';
import { AccessTokenService } from './session-tokens';

import type { Role } from './roles';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

// Set on the request for the controllers: who calls, with which role and session.
export interface AuthenticatedUser {
  id: string;
  role: Role;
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

function insufficientRole(): ForbiddenException {
  return new ForbiddenException({
    code: 'INSUFFICIENT_ROLE',
    detail: 'Your account does not have the role this route requires.',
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
    private readonly repository: AuthRepository,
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
    const session = await this.repository.findSessionAccount(claims.sid);
    const now = new Date();
    const isValid =
      session?.userId === claims.sub &&
      session.revokedAt === null &&
      session.expiresAt.getTime() > now.getTime() &&
      isAccountActive(session, now);
    return isValid ? { id: claims.sub, role: claims.role, sessionId: claims.sid } : undefined;
  }

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const minimums = minimumRoles(this.reflector, targets);
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      PUBLIC_ROUTE_KEY,
      targets,
    );
    // A route that asks for a role is never public, even if it also says @Public().
    if (isPublic === true && minimums.length === 0) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = await this.authenticate(request);
    if (user === undefined) {
      throw unauthenticated();
    }
    /*
    The role of the access token: a role given or removed takes effect with the next token (login,
    or refresh once P001-011 renews it), at most 15 minutes later. The @MinRole() of the handler and
    the one of its controller both apply.
    */
    if (minimums.some((minimum) => !hasMinimumRole(user.role, minimum))) {
      throw insufficientRole();
    }
    request.user = user;
    return true;
  }
}
