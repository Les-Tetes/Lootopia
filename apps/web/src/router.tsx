import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from '@tanstack/react-router';

import { RootLayout } from '@/components/RootLayout';
import { PageRouteError, RouteError, RoutePending } from '@/components/RouteError';
import { BackOfficeLayout } from '@/layouts/BackOfficeLayout';
import { PlayerLayout } from '@/layouts/PlayerLayout';
import { VisitorLayout } from '@/layouts/VisitorLayout';
import { parseDeniedSpace, Role } from '@/lib/roles';
import { redirectSignedInUser, requireRole, requireSignedInUser } from '@/lib/route-guards';
import { LandingPage } from '@/pages/LandingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

import type { DeniedSpace } from '@/lib/roles';

// The homes accept `?denied=`: set by requireRole when a user is sent back from another role's space (RoleDeniedNotice).
function validateDeniedSearch(search: Record<string, unknown>): { denied?: DeniedSpace } {
  const denied = parseDeniedSpace(search['denied']);
  return denied === undefined ? {} : { denied };
}

// Pages fail inside their layout's <main> (RouteError); the root and the layouts fail on a whole page (PageRouteError).
// Routes declared in code (no file-based routing): the whole tree stays readable in this file.
const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
  errorComponent: PageRouteError,
});

// Landing page of a visitor (mockup J01): a whole page, without the player header and bar.
const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: redirectSignedInUser,
  component: LandingPage,
  errorComponent: PageRouteError,
});

// Sign-up and login forms (mockup J02): header only. CU1.1: a signed-in user has no access to them.
const visitorLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'visitor',
  component: VisitorLayout,
  errorComponent: PageRouteError,
});
// The forms (TanStack Form, Zod) stay out of the entry chunk.
const registerRoute = createRoute({
  getParentRoute: () => visitorLayoutRoute,
  path: '/register',
  beforeLoad: redirectSignedInUser,
  component: lazyRouteComponent(async () => await import('@/pages/RegisterPage'), 'RegisterPage'),
});
const loginRoute = createRoute({
  getParentRoute: () => visitorLayoutRoute,
  path: '/login',
  beforeLoad: redirectSignedInUser,
  component: lazyRouteComponent(async () => await import('@/pages/LoginPage'), 'LoginPage'),
});

// Player template (mobile, header and bottom navigation)
const playerLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'player',
  component: PlayerLayout,
  errorComponent: PageRouteError,
});
// Pages of a signed-in player: guarded once here, so a page added under this route cannot be left open to visitors.
const signedInRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  id: 'signed-in',
  beforeLoad: requireSignedInUser,
});
// Home of a signed-in player (mockup J03).
const playerHomeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: '/home',
  validateSearch: validateDeniedSearch,
  component: lazyRouteComponent(
    async () => await import('@/pages/PlayerHomePage'),
    'PlayerHomePage',
  ),
});
// Explicit empty screens until their tickets: catalogue (P001-040), « Mes chasses » and profile (signed-in only).
const catalogueRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/hunts',
  component: lazyRouteComponent(async () => await import('@/pages/CataloguePage'), 'CataloguePage'),
});
const myHuntsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: '/my-hunts',
  component: lazyRouteComponent(async () => await import('@/pages/MyHuntsPage'), 'MyHuntsPage'),
});
const profileRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: '/profile',
  component: lazyRouteComponent(async () => await import('@/pages/ProfilePage'), 'ProfilePage'),
});
// Demo page and its form libraries: registered in development only, so the production build drops them.
const designSystemRoutes = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => playerLayoutRoute,
        path: '/design-system',
        component: lazyRouteComponent(
          async () => await import('@/pages/DesignSystemPage'),
          'DesignSystemPage',
        ),
      }),
    ]
  : [];

// Organizer and administrator template (computer, side navigation). Each space requires its own role (P001-014).
const backOfficeLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'back-office',
  component: BackOfficeLayout,
  errorComponent: PageRouteError,
});
const organizerRoute = createRoute({
  getParentRoute: () => backOfficeLayoutRoute,
  path: '/organizer',
  validateSearch: validateDeniedSearch,
  beforeLoad: requireRole(Role.Organizer),
  component: lazyRouteComponent(
    async () => await import('@/pages/OrganizerHomePage'),
    'OrganizerHomePage',
  ),
});
const adminRoute = createRoute({
  getParentRoute: () => backOfficeLayoutRoute,
  path: '/admin',
  validateSearch: validateDeniedSearch,
  beforeLoad: requireRole(Role.Administrator),
  component: lazyRouteComponent(async () => await import('@/pages/AdminHomePage'), 'AdminHomePage'),
});

export const routeTree = rootRoute.addChildren([
  landingRoute,
  visitorLayoutRoute.addChildren([registerRoute, loginRoute]),
  playerLayoutRoute.addChildren([
    signedInRoute.addChildren([playerHomeRoute, myHuntsRoute, profileRoute]),
    catalogueRoute,
    ...designSystemRoutes,
  ]),
  backOfficeLayoutRoute.addChildren([organizerRoute, adminRoute]),
]);

export const router = createRouter({
  routeTree,
  defaultErrorComponent: RouteError,
  defaultPendingComponent: RoutePending,
  // Load a lazy page as soon as the user hovers or touches its link; show the pending state after 200 ms, not 1 s.
  defaultPreload: 'intent',
  defaultPendingMs: 200,
  defaultPendingMinMs: 0,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
