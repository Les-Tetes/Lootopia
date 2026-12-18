/**
@jest-environment jsdom
*/
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { markSessionHint } from '@/features/auth/session-hint';
import { isRestoreFailed, restoreSession } from '@/features/auth/session-refresh';

import { RootLayout } from './RootLayout';

// jsdom has no `fetch`: the mock is installed on the global object.
const fetchMock = jest.fn<typeof fetch>();
Object.defineProperty(globalThis, 'fetch', { value: fetchMock });

async function renderApp(): Promise<void> {
  const rootRoute = createRootRoute({ component: RootLayout });
  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <p>Accueil</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([home]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByText('Accueil');
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockRejectedValue(new TypeError('offline'));
  localStorage.clear();
  markSessionHint();
});

afterEach(() => {
  localStorage.clear();
});

describe('RootLayout session notice', () => {
  it('render_restoreFailedForLackOfNetwork_tellsTheUserAndRetriesOnClick', async () => {
    await restoreSession();
    await renderApp();
    const callsBefore = fetchMock.mock.calls.length;

    expect(screen.getByRole('status').textContent).toContain('votre session n');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    expect(fetchMock.mock.calls).toHaveLength(callsBefore + 1);
    expect(isRestoreFailed()).toBe(true);
  });

  it('online_afterAFailedRestore_retriesByItself', async () => {
    await renderApp();
    await act(async () => {
      await restoreSession();
    });
    const callsBefore = fetchMock.mock.calls.length;

    await act(async () => {
      dispatchEvent(new Event('online'));
      await Promise.resolve();
    });

    expect(fetchMock.mock.calls).toHaveLength(callsBefore + 1);
  });
});
