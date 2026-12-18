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
import { useEffect } from 'react';

import { startSession } from '@/features/auth/auth-session';
import { isRestoreFailed } from '@/features/auth/restore-failure';
import { markSessionHint } from '@/features/auth/session-hint';
import { restoreSession } from '@/features/auth/session-refresh';

import { RootLayout } from './RootLayout';

import type { JSX } from 'react';

// Counts the mounts of the page, to see when the layout starts it again.
const pageMounts = { count: 0 };
function HomePage(): JSX.Element {
  useEffect(() => {
    pageMounts.count += 1;
  }, []);
  return <p>Accueil</p>;
}

const USER = { id: 'user-1', nickname: 'Explorer', roles: ['JOUEUR'] };

// jsdom has no `fetch`: the mock is installed on the global object.
const fetchMock = jest.fn<typeof fetch>();
Object.defineProperty(globalThis, 'fetch', { value: fetchMock });

async function renderApp(): Promise<void> {
  const rootRoute = createRootRoute({ component: RootLayout });
  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: HomePage,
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
  pageMounts.count = 0;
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

  it('retry_sessionBack_remountsThePageOnce', async () => {
    await restoreSession();
    await renderApp();
    // jsdom has no `Response` either: only what the API client reads.
    const body = JSON.stringify({ accessToken: 'new-token', expiresIn: 900, user: USER });
    const bodyText = Promise.resolve(body);
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => await bodyText,
    } as Response);

    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    await screen.findByText('Accueil');
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(pageMounts.count).toBe(2);
  });

  it('failureCleared_byASessionStartedElsewhere_hidesTheNoticeWithoutRemountingThePage', async () => {
    await restoreSession();
    await renderApp();

    act(() => {
      startSession({ accessToken: 'token', expiresIn: 900, user: USER });
    });

    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(pageMounts.count).toBe(1);
  });
});
