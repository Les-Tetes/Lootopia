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
import { render, screen } from '@testing-library/react';

import { startSession } from '@/features/auth/auth-session';
import { setAccessToken } from '@/lib/access-token';

import { AdminHomePage } from './AdminHomePage';
import { HomePage } from './HomePage';
import { OrganizerHomePage } from './OrganizerHomePage';

import type { JSX } from 'react';

async function renderPage(Page: () => JSX.Element): Promise<void> {
  const rootRoute = createRootRoute();
  const pageRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: Page });
  const otherRoutes = ['/register', '/login', '/hunts'].map((path) =>
    createRoute({ getParentRoute: () => rootRoute, path }),
  );
  const router = createRouter({
    routeTree: rootRoute.addChildren([pageRoute, ...otherRoutes]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1 });
}

afterEach(() => {
  setAccessToken(null);
});

describe('HomePage', () => {
  it('render_visitor_offersSignUpAndLogin', async () => {
    await renderPage(HomePage);

    expect(screen.getByRole('link', { name: 'Créer un compte' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Se connecter' })).toBeTruthy();
  });

  it('render_signedInPlayer_offersTheirSpaceInsteadOfSignUp', async () => {
    startSession({
      accessToken: 'token',
      expiresIn: 900,
      user: { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] },
    });

    await renderPage(HomePage);

    expect(screen.getByRole('link', { name: 'Accéder à mon espace' }).getAttribute('href')).toBe(
      '/hunts',
    );
    expect(screen.queryByRole('link', { name: 'Créer un compte' })).toBeNull();
  });
});

describe('placeholder homes', () => {
  it('render_organizerHome_explainsThePlaceholder', async () => {
    await renderPage(OrganizerHomePage);

    expect(screen.getByText('Cet espace sera bientôt disponible.')).toBeTruthy();
  });

  it('render_adminHome_explainsThePlaceholder', async () => {
    await renderPage(AdminHomePage);

    expect(screen.getByText('Cet espace sera bientôt disponible.')).toBeTruthy();
  });
});
