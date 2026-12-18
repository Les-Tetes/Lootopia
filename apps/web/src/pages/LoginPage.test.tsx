/**
@jest-environment jsdom
*/
import { describe, expect, it } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';

import { LoginPage } from './LoginPage';

async function renderLogin(url: string): Promise<void> {
  const rootRoute = createRootRoute();
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/login',
    validateSearch: (search: Record<string, unknown>) =>
      search['session'] === 'expired' ? { session: 'expired' } : {},
    component: LoginPage,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([loginRoute]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1, name: 'Se connecter' });
}

describe('LoginPage', () => {
  it('render_afterAClosedSession_explainsItAndMovesTheFocusThere', async () => {
    await renderLogin('/login?session=expired');

    const notice = screen.getByText(/Votre session a expiré/);

    expect(notice.textContent).toBe('Votre session a expiré. Reconnectez-vous pour continuer.');
    expect(document.activeElement).toBe(notice);
  });

  it('render_directVisit_showsNoNotice', async () => {
    await renderLogin('/login');

    expect(screen.queryByText(/Votre session a expiré/)).toBeNull();
  });
});
