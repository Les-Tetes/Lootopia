import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';

import { RootLayout } from '@/components/RootLayout';
import { PageRouteError, RouteError, RoutePending } from '@/components/RouteError';
import { getSessionUser, homePathFor } from '@/features/auth/auth-session';
import { BackOfficeLayout } from '@/layouts/BackOfficeLayout';
import { PlayerLayout } from '@/layouts/PlayerLayout';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';

// Pages fail inside their layout's <main> (RouteError); the root and the layouts fail on a whole page (PageRouteError).
// Routes declared in code (no file-based routing): the whole tree stays readable in this file.
const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
  errorComponent: PageRouteError,
});

// Player template (mobile, bottom navigation)
const playerLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'player',
  component: PlayerLayout,
  errorComponent: PageRouteError,
});
const homeRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/',
  component: HomePage,
});
// CU1.1: a signed-in user has no access to the sign-up or login forms.
function redirectSignedInUser(): void {
  const user = getSessionUser();
  if (user !== null) {
    // `throw: true`: TanStack Router throws the redirect itself.
    redirect({ to: homePathFor(user.roles), throw: true });
  }
}
// The forms (TanStack Form, Zod) stay out of the entry chunk.
const registerRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/register',
  beforeLoad: redirectSignedInUser,
  component: lazyRouteComponent(async () => await import('@/pages/RegisterPage'), 'RegisterPage'),
});
const loginRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/login',
  beforeLoad: redirectSignedInUser,
  component: lazyRouteComponent(async () => await import('@/pages/LoginPage'), 'LoginPage'),
});
// CU6.1: the profile needs a session; without one, the login form.
function requireSignedInUser(): void {
  if (getSessionUser() === null) {
    redirect({ to: '/login', throw: true });
  }
}
const profileRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/profile',
  beforeLoad: requireSignedInUser,
  // `saved`: the profile was just saved, the page confirms it.
  validateSearch: (search: Record<string, unknown>): { saved?: true } =>
    search['saved'] === true ? { saved: true } : {},
  component: lazyRouteComponent(async () => await import('@/pages/ProfilePage'), 'ProfilePage'),
});
const profileEditRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/profile/edit',
  beforeLoad: requireSignedInUser,
  component: lazyRouteComponent(
    async () => await import('@/pages/ProfileEditPage'),
    'ProfileEditPage',
  ),
});
const catalogueRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/hunts',
  component: lazyRouteComponent(async () => await import('@/pages/CataloguePage'), 'CataloguePage'),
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

// Organizer and administrator template (computer, side navigation)
const backOfficeLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'back-office',
  component: BackOfficeLayout,
  errorComponent: PageRouteError,
});
const organizerRoute = createRoute({
  getParentRoute: () => backOfficeLayoutRoute,
  path: '/organizer',
  component: lazyRouteComponent(
    async () => await import('@/pages/OrganizerHomePage'),
    'OrganizerHomePage',
  ),
});
const adminRoute = createRoute({
  getParentRoute: () => backOfficeLayoutRoute,
  path: '/admin',
  component: lazyRouteComponent(async () => await import('@/pages/AdminHomePage'), 'AdminHomePage'),
});

export const routeTree = rootRoute.addChildren([
  playerLayoutRoute.addChildren([
    homeRoute,
    registerRoute,
    loginRoute,
    catalogueRoute,
    profileRoute,
    profileEditRoute,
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
