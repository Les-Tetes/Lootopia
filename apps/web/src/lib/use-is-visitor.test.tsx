/**
@jest-environment jsdom
*/
import { afterEach, describe, expect, it } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';

import { startSession } from '@/features/auth/auth-session';
import { setAccessToken } from '@/lib/access-token';

import { useIsVisitor } from './use-is-visitor';

import type { JSX } from 'react';

// A layout kept between pages, like PlayerLayout.
function Layout(): JSX.Element {
  const isVisitor = useIsVisitor();
  return (
    <>
      <p>{isVisitor ? 'visitor' : 'signed in'}</p>
      <Outlet />
    </>
  );
}

// Renders the layout on /hunts; returns a way to navigate to /home.
function renderLayout(): () => Promise<void> {
  const rootRoute = createRootRoute();
  const layoutRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: 'layout',
    component: Layout,
  });
  const pages = ['/hunts', '/home'].map((path) =>
    createRoute({ getParentRoute: () => layoutRoute, path, component: () => <h1>{path}</h1> }),
  );
  const router = createRouter({
    routeTree: rootRoute.addChildren([layoutRoute.addChildren(pages)]),
    history: createMemoryHistory({ initialEntries: ['/hunts'] }),
  });
  render(<RouterProvider router={router} />);
  return async () => {
    await router.navigate({ to: '/home' });
  };
}

function signIn(): void {
  startSession({
    accessToken: 'token',
    expiresIn: 900,
    user: { id: 'user-1', nickname: 'Kim', roles: ['JOUEUR'] },
  });
}

afterEach(() => {
  setAccessToken(null);
});

describe('useIsVisitor', () => {
  it('useIsVisitor_noSession_isTrue', async () => {
    renderLayout();

    await screen.findByRole('heading', { level: 1, name: '/hunts' });
    expect(screen.getByText('visitor')).toBeTruthy();
  });

  it('useIsVisitor_signedIn_isFalse', async () => {
    signIn();

    renderLayout();

    await screen.findByRole('heading', { level: 1, name: '/hunts' });
    expect(screen.getByText('signed in')).toBeTruthy();
  });

  it('useIsVisitor_sessionEndedThenNavigation_isTrueAgain', async () => {
    signIn();
    const goHome = renderLayout();
    await screen.findByRole('heading', { level: 1, name: '/hunts' });

    setAccessToken(null);
    await act(async () => {
      await goHome();
    });

    await screen.findByRole('heading', { level: 1, name: '/home' });
    expect(screen.getByText('visitor')).toBeTruthy();
  });
});
