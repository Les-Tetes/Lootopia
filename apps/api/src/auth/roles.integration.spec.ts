// Integration tests of the roles (issue #29, cahier § 4.3, CR-1) on the whole API and a real
// database: the matrix role x route family, deny by default, and the inventory of the routes.
import { describe, expect, it } from '@jest/globals';
import { Controller, Get, Module, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';

import { Public, PUBLIC_ROUTE_KEY } from './public.decorator';
import { Role } from './roles';
import { requiredRoleLevels, Roles } from './roles.decorator';
import { PASSWORD, useAuthTestApp } from './testing/auth-test-app';

import type { RoleCode } from './roles';

// Stand for the route families of the cahier (§ 8.6): GET /me comes with P001-017, the organizer and
// administration routes with their tickets.
@Controller('me')
class TestMeController {
  @Get()
  public read(): { family: string } {
    return { family: 'me' };
  }
}

@Roles(Role.Organizer)
@Controller('organizer')
class TestOrganizerController {
  @Get()
  public read(): { family: string } {
    return { family: 'organizer' };
  }
}

@Roles(Role.Administrator)
@Controller('admin')
class TestAdminController {
  @Get()
  public read(): { family: string } {
    return { family: 'admin' };
  }
}

// A mistake: @Public() and @Roles() on the same route. The role wins.
@Controller('test-public-with-role')
class TestPublicWithRoleController {
  @Public()
  @Roles(Role.Administrator)
  @Get()
  public read(): { family: string } {
    return { family: 'public-with-role' };
  }
}

// A handler cannot loosen the role of its controller: both @Roles() apply.
@Roles(Role.Administrator)
@Controller('test-class-and-handler-roles')
class TestClassAndHandlerRolesController {
  @Roles(Role.Player)
  @Get()
  public read(): { family: string } {
    return { family: 'class-and-handler-roles' };
  }
}

@Module({
  imports: [DiscoveryModule],
  controllers: [
    TestMeController,
    TestOrganizerController,
    TestAdminController,
    TestPublicWithRoleController,
    TestClassAndHandlerRolesController,
  ],
})
class TestRoleRoutesModule {}

const auth = useAuthTestApp({}, [TestRoleRoutesModule]);

async function grantRoles(userId: string, roles: RoleCode[]): Promise<void> {
  await auth
    .database()
    .query(
      'INSERT INTO posseder (id_utilisateur, code_role) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING',
      [userId, roles],
    );
}

async function logIn(email: string): Promise<string> {
  const response = await auth.post('/auth/login', { email, password: PASSWORD });
  const body = (await response.json()) as { accessToken: string };
  return body.accessToken;
}

// A new account holding the Player role plus `extraRoles`, and the access token of a login made after.
async function accessTokenWithRoles(extraRoles: RoleCode[]): Promise<string> {
  const player = await auth.registeredPlayer();
  await grantRoles(player.id, extraRoles);
  return await logIn(player.email);
}

async function statusOf(path: string, accessToken?: string): Promise<number> {
  const response = await fetch(auth.url(`/api/v1${path}`), {
    headers: accessToken === undefined ? {} : { Authorization: `Bearer ${accessToken}` },
  });
  return response.status;
}

describe('role matrix (cahier § 4.3, CR-1)', () => {
  it('matrix_player_reachesMeOnly', async () => {
    const token = await accessTokenWithRoles([]);

    expect(await statusOf('/me', token)).toBe(200);
    expect(await statusOf('/organizer', token)).toBe(403);
    expect(await statusOf('/admin', token)).toBe(403);
  });

  it('matrix_organizer_reachesMeAndOrganizer', async () => {
    const token = await accessTokenWithRoles([Role.Organizer]);

    expect(await statusOf('/me', token)).toBe(200);
    expect(await statusOf('/organizer', token)).toBe(200);
    expect(await statusOf('/admin', token)).toBe(403);
  });

  it('matrix_administratorWithoutOrganizer_gets403OnOrganizer', async () => {
    const token = await accessTokenWithRoles([Role.Administrator]);

    expect(await statusOf('/me', token)).toBe(200);
    expect(await statusOf('/organizer', token)).toBe(403);
    expect(await statusOf('/admin', token)).toBe(200);
  });

  it('matrix_administratorAndOrganizer_reachesEveryFamily', async () => {
    const token = await accessTokenWithRoles([Role.Organizer, Role.Administrator]);

    expect(await statusOf('/me', token)).toBe(200);
    expect(await statusOf('/organizer', token)).toBe(200);
    expect(await statusOf('/admin', token)).toBe(200);
  });

  it('matrix_anonymous_gets401OnEveryFamily', async () => {
    expect(await statusOf('/me')).toBe(401);
    expect(await statusOf('/organizer')).toBe(401);
    expect(await statusOf('/admin')).toBe(401);
  });

  it('matrix_invalidTokenOnAdmin_returns401Not403', async () => {
    expect(await statusOf('/admin', 'not.a.token')).toBe(401);
  });

  it('forbidden_playerOnAdmin_answersProblemJsonInsufficientRole', async () => {
    const token = await accessTokenWithRoles([]);

    const response = await fetch(auth.url('/api/v1/admin'), {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(403);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({
      status: 403,
      code: 'INSUFFICIENT_ROLE',
      instance: '/api/v1/admin',
    });
  });

  it('roles_grantedAfterLogin_takeEffectWithTheNextToken', async () => {
    const player = await auth.registeredPlayer();
    await grantRoles(player.id, [Role.Administrator]);

    expect(await statusOf('/admin', player.accessToken)).toBe(403);
    expect(await statusOf('/admin', await logIn(player.email))).toBe(200);
  });

  it('roles_publicAndRolesOnTheSameRoute_stillRequireTheRole', async () => {
    const playerToken = await accessTokenWithRoles([]);

    expect(await statusOf('/test-public-with-role')).toBe(401);
    expect(await statusOf('/test-public-with-role', playerToken)).toBe(403);
  });
});

describe('roles on a controller and on its handler', () => {
  it('roles_handlerRoleUnderAController_bothRolesApply', async () => {
    const playerToken = await accessTokenWithRoles([]);
    const administratorToken = await accessTokenWithRoles([Role.Administrator]);

    expect(await statusOf('/test-class-and-handler-roles', playerToken)).toBe(403);
    expect(await statusOf('/test-class-and-handler-roles', administratorToken)).toBe(200);
  });
});

interface RouteAccess {
  route: string;
  isPublic: boolean;
  roleLevels: RoleCode[][];
}

type Handler = (...arguments_: never[]) => unknown;

// The route handlers of a controller, inherited ones included (MetadataScanner walks the prototype chain).
function handlersOf(prototype: object): Handler[] {
  return new MetadataScanner()
    .getAllMethodNames(prototype)
    .map((name): unknown => Reflect.get(prototype, name))
    .filter((value): value is Handler => typeof value === 'function');
}

// '/admin/', ['admin', 'x'] -> every path, without empty segments (leading, trailing or doubled slashes).
function pathsOf(value: unknown): string[] {
  const paths: unknown[] = Array.isArray(value) ? value : [value ?? ''];
  return paths.map((path) =>
    String(path)
      .split('/')
      .filter((part) => part !== '')
      .join('/'),
  );
}

function joinPath(controllerPath: string, handlerPath: string): string {
  return `/${[controllerPath, handlerPath].filter((part) => part !== '').join('/')}`;
}

// Every route of the application, with what AuthGuard reads on it (same metadata, same precedence).
function listRoutes(): RouteAccess[] {
  const app = auth.app();
  const reflector = app.get(Reflector);
  return app
    .get(DiscoveryService)
    .getControllers()
    .flatMap(({ metatype }) => {
      if (typeof metatype !== 'function') {
        return [];
      }
      const controllerPaths = pathsOf(reflector.get<unknown>(PATH_METADATA, metatype));
      return handlersOf(metatype.prototype as object)
        .filter((handler) => reflector.get<unknown>(PATH_METADATA, handler) !== undefined)
        .flatMap((handler) => {
          const method: string =
            RequestMethod[reflector.get<RequestMethod>(METHOD_METADATA, handler)];
          const roleLevels = requiredRoleLevels(reflector, [handler, metatype]);
          const isPublic = reflector.getAllAndOverride<boolean | undefined>(PUBLIC_ROUTE_KEY, [
            handler,
            metatype,
          ]);
          return controllerPaths.flatMap((controllerPath) =>
            pathsOf(reflector.get<unknown>(PATH_METADATA, handler)).map((handlerPath) => ({
              route: `${method} ${joinPath(controllerPath, handlerPath)}`,
              isPublic: isPublic === true && roleLevels.length === 0,
              roleLevels,
            })),
          );
        });
    });
}

interface ExpressLayer {
  route?: { path: string; methods: Record<string, boolean> };
}

// The routes Express really serves, without the /api/v1 prefix: a module prefix (RouterModule) shows up here.
function listServedRoutes(): string[] {
  const express = auth.app().getHttpAdapter().getInstance() as {
    router: { stack: ExpressLayer[] };
  };
  return express.router.stack.flatMap(({ route }) =>
    route === undefined
      ? []
      : Object.keys(route.methods).map(
          (method) => `${method.toUpperCase()} ${route.path.replace(/^\/api\/v1(?=\/)/u, '')}`,
        ),
  );
}

// Exactly the role of the family on one level: @Roles(Role.Organizer, Role.Administrator) on /admin would let organizers in.
function requiresOnly(roleLevels: RoleCode[][], role: RoleCode): boolean {
  return roleLevels.some(
    (roles) => roles.length > 0 && roles.every((required) => required === role),
  );
}

describe('route inventory (deny by default)', () => {
  it('inventory_publicRoutes_areExactlyHealthRegisterAndLogin', () => {
    const publicRoutes = listRoutes()
      .filter((access) => access.isPublic)
      .map((access) => access.route)
      .toSorted((left, right) => left.localeCompare(right));

    expect(publicRoutes).toEqual(['GET /health', 'POST /auth/login', 'POST /auth/register']);
  });

  it('inventory_organizerAndAdminRoutes_requireTheirRole', () => {
    const misprotected = listRoutes().filter(
      ({ route, roleLevels }) =>
        (/^\w+ \/organizer(?:\/|$)/u.test(route) && !requiresOnly(roleLevels, Role.Organizer)) ||
        (/^\w+ \/admin(?:\/|$)/u.test(route) && !requiresOnly(roleLevels, Role.Administrator)),
    );

    expect(listRoutes().map((access) => access.route)).toContain('GET /admin');
    expect(misprotected).toEqual([]);
  });

  it('inventory_listsEveryRouteExpressServes', () => {
    const listed = new Set(listRoutes().map((access) => access.route));

    expect(listServedRoutes()).toContain('GET /admin');
    expect(listServedRoutes().filter((route) => !listed.has(route))).toEqual([]);
  });
});
