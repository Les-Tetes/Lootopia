/**
@jest-environment jsdom
*/
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';

import { aProfile } from '@/features/profile/profile-test-data';
import { api } from '@/lib/api';

import { ProfileEditPage } from './ProfileEditPage';

const request = jest.spyOn(api, 'request');

async function renderPage(): Promise<void> {
  const rootRoute = createRootRoute();
  const editRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/profile/edit',
    component: ProfileEditPage,
  });
  const profileRoute = createRoute({ getParentRoute: () => rootRoute, path: '/profile' });
  const router = createRouter({
    routeTree: rootRoute.addChildren([editRoute, profileRoute]),
    history: createMemoryHistory({ initialEntries: ['/profile/edit'] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { level: 1 });
}

afterEach(() => {
  jest.clearAllMocks();
});

describe('ProfileEditPage', () => {
  it('render_profileLoading_announcesTheLoading', async () => {
    request.mockReturnValue(
      new Promise(() => {
        // never settles
      }),
    );

    await renderPage();

    expect(screen.getByRole('status').textContent).toBe('Chargement du profil…');
  });

  it('render_profileLoaded_showsTheFormAndNoLoading', async () => {
    request.mockResolvedValue(aProfile());

    await renderPage();

    expect(await screen.findByLabelText('Pseudo')).toBeTruthy();
    expect(screen.queryByText('Chargement du profil…')).toBeNull();
  });

  it('render_loadingFailed_showsTheError', async () => {
    request.mockRejectedValue(new Error('offline'));

    await renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/n’a pas pu être chargé/);
  });
});
