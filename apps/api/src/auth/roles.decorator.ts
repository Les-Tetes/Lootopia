import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

import type { Role } from './roles';
import type { Reflector } from '@nestjs/core';

export const MINIMUM_ROLE_KEY = 'minimumRole';

/*
Reserves a controller or a route to the callers whose role is at least the given one (AuthGuard): a
session is required (401 without one), then the role (403 INSUFFICIENT_ROLE). The roles are
hierarchical: a controller under /organizer takes @MinRole(Role.Organizer) and an administrator
passes too; one under /admin takes @MinRole(Role.Administrator) (see docs/api.md). It wins over
@Public(): a route with both still requires the role. On a class and on one of its handlers, both
apply: a handler cannot loosen the role of its controller.
*/
export const MinRole = (role: Role): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(MINIMUM_ROLE_KEY, role),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'UNAUTHENTICATED: no valid session.' }),
    ApiForbiddenResponse({
      description: 'INSUFFICIENT_ROLE: the role of the account is below the required one.',
    }),
  );

type MetadataTarget = Parameters<Reflector['get']>[1];

// The @MinRole() minimums of a route (handler and controller); the caller must reach each of them.
export function minimumRoles(reflector: Reflector, targets: readonly MetadataTarget[]): Role[] {
  return targets
    .map((target) => reflector.get<Role | undefined>(MINIMUM_ROLE_KEY, target))
    .filter((role) => role !== undefined);
}
