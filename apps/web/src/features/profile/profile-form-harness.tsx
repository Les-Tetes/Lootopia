// Renders « Modifier mon profil » inside a router for the tests of ProfileForm (shared by its test files).
import { jest } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { aProfile } from './profile-test-data';
import { ProfileForm } from './ProfileForm';

import type { ConsentName, ProfileChanges } from './profile-api';
import type { JSX } from 'react';

export const onSubmit = jest.fn<(changes: ProfileChanges) => Promise<void>>();
export const onSaved = jest.fn<(wasChanged: boolean) => void>();
export const onConsentChange = jest.fn<(name: ConsentName, isGranted: boolean) => Promise<void>>();

// The form blocks the navigation of the router: it renders inside one, with a link to leave.
export async function renderForm(): Promise<void> {
  const rootRoute = createRootRoute();
  const formRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: (): JSX.Element => (
      <>
        <Link to="/hunts">Quitter</Link>
        <ProfileForm
          profile={aProfile()}
          onSubmit={onSubmit}
          onSaved={onSaved}
          onConsentChange={onConsentChange}
        />
      </>
    ),
  });
  const elsewhereRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/hunts',
    component: (): JSX.Element => <h1>Ailleurs</h1>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([formRoute, elsewhereRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByLabelText('Pseudo');
}

export async function replaceNickname(nickname: string): Promise<void> {
  await userEvent.clear(screen.getByLabelText('Pseudo'));
  await userEvent.type(screen.getByLabelText('Pseudo'), nickname);
}

export async function save(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
}

export function consentSwitch(name: RegExp): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('switch', { name });
}

export const revokeObjectURL = jest.fn<(url: string) => void>();

/**
Resets the mocks of the form and gives jsdom object URLs; to call before each test.
*/
export function resetFormMocks(): void {
  jest.clearAllMocks();
  onSubmit.mockResolvedValue();
  onConsentChange.mockResolvedValue();
  // jsdom has no object URLs.
  let previewCount = 0;
  Object.assign(URL, {
    createObjectURL: () => `blob:preview-${String(++previewCount)}`,
    revokeObjectURL,
  });
}
