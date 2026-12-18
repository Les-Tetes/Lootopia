import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

import type { RoleCode } from './roles';

export const REQUIRED_ROLES_KEY = 'requiredRoles';

/*
Reserves a controller or a route to the callers holding one of the given roles (AuthGuard): a session
is required (401 without one), then the role (403 INSUFFICIENT_ROLE). A controller under /organizer
takes @Roles(Role.Organizer), one under /admin @Roles(Role.Administrator) (see docs/api.md). It wins
over @Public(): a route with both still requires the role.
*/
export const Roles = (...roles: [RoleCode, ...RoleCode[]]): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(REQUIRED_ROLES_KEY, roles),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'UNAUTHENTICATED: no valid session.' }),
    ApiForbiddenResponse({
      description: 'INSUFFICIENT_ROLE: the account lacks the required role.',
    }),
  );
