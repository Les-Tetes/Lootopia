/**
@jest-environment jsdom
*/
import { describe, expect, it, jest } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { PageRouteError, RootPending, RouteError } from './RouteError';

describe('RouteError', () => {
  it('retryButton_click_resetsRouteWithoutReloadingThePage', async () => {
    const reset = jest.fn();
    const rootRoute = createRootRoute({ component: () => <RouteError reset={reset} /> });
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    const invalidate = jest.spyOn(router, 'invalidate');
    render(<RouterProvider router={router} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

    expect(reset).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('RouteError_insideLayout_rendersNoMainLandmark', async () => {
    const rootRoute = createRootRoute({ component: () => <RouteError reset={jest.fn()} /> });
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    render(<RouterProvider router={router} />);

    await screen.findByRole('heading', { name: 'Une erreur est survenue' });

    expect(screen.queryByRole('main')).toBeNull();
  });

  it('PageRouteError_rootOrLayoutCrash_rendersMainContentLandmark', async () => {
    const rootRoute = createRootRoute({ component: () => <PageRouteError reset={jest.fn()} /> });
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    render(<RouterProvider router={router} />);

    const actual = await screen.findByRole('main');

    expect(actual.id).toBe('main-content');
  });
});

describe('RootPending', () => {
  it('RootPending_whileRestoringTheSession_rendersABusyLandmarkWithAStatus', async () => {
    const rootRoute = createRootRoute({ component: RootPending });
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    render(<RouterProvider router={router} />);

    const actual = await screen.findByRole('main');

    expect(actual.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('Chargement…');
  });
});
