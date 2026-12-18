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
import { render, screen, waitFor } from '@testing-library/react';

import { aProfile } from '@/features/profile/profile-test-data';
import { api } from '@/lib/api';

import { ProfilePage } from './ProfilePage';

import type { AnyRouter } from '@tanstack/react-router';

const request = jest.spyOn(api, 'request');
const requestBlob = jest.spyOn(api, 'requestBlob');

async function renderPageWithoutWaiting(url: string): Promise<AnyRouter> {
  const rootRoute = createRootRoute();
  const profileRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/profile',
    validateSearch: (search: Record<string, unknown>): { saved?: true } =>
      search['saved'] === true ? { saved: true } : {},
    component: ProfilePage,
  });
  const editRoute = createRoute({ getParentRoute: () => rootRoute, path: '/profile/edit' });
  const router = createRouter({
    routeTree: rootRoute.addChildren([profileRoute, editRoute]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole('status');
  return router;
}

async function renderPage(url: string): Promise<AnyRouter> {
  const router = await renderPageWithoutWaiting(url);
  await screen.findByRole('heading', { level: 1 });
  return router;
}

afterEach(() => {
  jest.clearAllMocks();
});

describe('ProfilePage', () => {
  it('render_loadedProfile_showsNicknameCrownsInitialsAndEditLink', async () => {
    request.mockResolvedValue(aProfile());

    await renderPage('/profile');

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Explorateur');
    expect(screen.getByText('Membre depuis mars 2026')).toBeTruthy();
    expect(screen.getByText(/1\s250/)).toBeTruthy();
    expect(screen.getByText('EX')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Modifier mon profil' }).getAttribute('href')).toBe(
      '/profile/edit',
    );
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('render_profileWithAvatar_showsTheAvatarImage', async () => {
    request.mockResolvedValue(aProfile({ avatarFileId: 'file-1' }));
    requestBlob.mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
    // jsdom has no object URLs.
    Object.assign(URL, { createObjectURL: () => 'blob:avatar', revokeObjectURL: jest.fn() });

    await renderPage('/profile');

    expect(await screen.findByRole('img', { name: 'Avatar de Explorateur' })).toBeTruthy();
    expect(requestBlob.mock.calls[0]?.[0]).toBe('/files/file-1');
  });

  it('render_afterSave_confirmsTheSave', async () => {
    request.mockResolvedValue(aProfile());

    await renderPage('/profile?saved=true');

    const status = await screen.findByRole('status');
    await waitFor(() => {
      expect(status.textContent).toBe('Votre profil a été enregistré.');
    });
  });

  it('render_afterSave_removesTheParameterSoThatAReloadDoesNotConfirmAgain', async () => {
    request.mockResolvedValue(aProfile());

    const router = await renderPage('/profile?saved=true');

    await waitFor(() => {
      expect(router.state.location.href).toBe('/profile');
    });
    expect(screen.getByRole('status').textContent).toBe('Votre profil a été enregistré.');
  });

  it('render_loading_announcesItInTheLiveRegion', async () => {
    request.mockReturnValue(
      new Promise(() => {
        // never settles
      }),
    );
    await renderPageWithoutWaiting('/profile');

    expect(screen.getByRole('status').textContent).toBe('Chargement du profil…');
  });

  it('render_loadingFailed_saysSo', async () => {
    request.mockRejectedValue(new Error('offline'));

    await renderPage('/profile');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/n’a pas pu être chargé/);
  });
});
