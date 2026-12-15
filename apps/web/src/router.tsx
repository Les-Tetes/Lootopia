import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';

import { RootLayout } from '@/components/RootLayout';
import { RouteError, RoutePending } from '@/components/RouteError';
import { BackOfficeLayout } from '@/layouts/BackOfficeLayout';
import { PlayerLayout } from '@/layouts/PlayerLayout';
import { AdminHomePage } from '@/pages/AdminHomePage';
import { DesignSystemPage } from '@/pages/DesignSystemPage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { OrganizerHomePage } from '@/pages/OrganizerHomePage';

// Routes declared in code (no file-based routing): the whole tree stays readable in this file.
const rootRoute = createRootRoute({ component: RootLayout, notFoundComponent: NotFoundPage });

// Player template (mobile, bottom navigation)
const playerLayoutRoute = createRoute({ getParentRoute: () => rootRoute, id: 'player', component: PlayerLayout });
const homeRoute = createRoute({ getParentRoute: () => playerLayoutRoute, path: '/', component: HomePage });
const designSystemRoute = createRoute({
  getParentRoute: () => playerLayoutRoute,
  path: '/design-system',
  component: DesignSystemPage,
});

// Organizer and administrator template (computer, side navigation)
const backOfficeLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'back-office',
  component: BackOfficeLayout,
});
const organizerRoute = createRoute({
  getParentRoute: () => backOfficeLayoutRoute,
  path: '/organizer',
  component: OrganizerHomePage,
});
const adminRoute = createRoute({ getParentRoute: () => backOfficeLayoutRoute, path: '/admin', component: AdminHomePage });

export const routeTree = rootRoute.addChildren([
  playerLayoutRoute.addChildren([homeRoute, designSystemRoute]),
  backOfficeLayoutRoute.addChildren([organizerRoute, adminRoute]),
]);

export const router = createRouter({ routeTree, defaultErrorComponent: RouteError, defaultPendingComponent: RoutePending });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
