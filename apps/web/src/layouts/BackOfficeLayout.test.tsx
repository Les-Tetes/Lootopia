/**
@jest-environment jsdom
*/
import { afterEach, describe, expect, it } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';

import { startSession } from '@/features/auth/auth-session';
import { setAccessToken } from '@/lib/access-token';

import { BackOfficeLayout } from './BackOfficeLayout';

async function renderLayoutFor(roles: string[]): Promise<string[]> {
  startSession({
    accessToken: 'token',
    expiresIn: 900,
    user: { id: 'user-1', nickname: 'Kim', roles },
  });
  const rootRoute = createRootRoute({ component: BackOfficeLayout });
  const otherRoutes = ['/', '/organizer', '/admin', '/home'].map((path) =>
    createRoute({ getParentRoute: () => rootRoute, path }),
  );
  const router = createRouter({
    routeTree: rootRoute.addChildren(otherRoutes),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  const navigation = await screen.findByRole('navigation', { name: 'Navigation principale' });
  return within(navigation)
    .getAllByRole('link')
    .map((link) => link.textContent);
}

afterEach(() => {
  setAccessToken(null);
});

describe('BackOfficeLayout menu', () => {
  it('render_organizer_showsTheOrganizerAndPlayerSpaces', async () => {
    expect(await renderLayoutFor(['JOUEUR', 'ORGANISATEUR'])).toEqual([
      'Organisateur',
      'Espace joueur',
    ]);
  });

  it('render_administratorWithoutOrganizer_showsAdministrationAndPlayerSpace', async () => {
    expect(await renderLayoutFor(['ADMINISTRATEUR', 'JOUEUR'])).toEqual([
      'Administration',
      'Espace joueur',
    ]);
  });

  it('render_administratorAndOrganizer_showsEverySpace', async () => {
    expect(await renderLayoutFor(['ADMINISTRATEUR', 'JOUEUR', 'ORGANISATEUR'])).toEqual([
      'Organisateur',
      'Administration',
      'Espace joueur',
    ]);
  });
});
