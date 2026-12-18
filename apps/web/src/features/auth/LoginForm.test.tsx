/**
@jest-environment jsdom
*/
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';

import { LoginForm } from './LoginForm';

import type { LoginValues } from './auth-schemas';
import type { JSX } from 'react';

const onSubmit = jest.fn<(values: LoginValues) => Promise<void>>();

async function renderForm(): Promise<void> {
  const rootRoute = createRootRoute();
  const formRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: (): JSX.Element => <LoginForm onSubmit={onSubmit} />,
  });
  const registerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/register' });
  const router = createRouter({
    routeTree: rootRoute.addChildren([formRoute, registerRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByLabelText('Adresse e-mail');
}

async function fillAndSubmit(): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Adresse e-mail'), 'player@example.test');
  await user.type(screen.getByLabelText('Mot de passe'), 'Abcdefghij1!');
  await user.click(screen.getByRole('button', { name: 'Se connecter' }));
}

beforeEach(() => {
  onSubmit.mockResolvedValue(undefined);
});

describe('LoginForm', () => {
  it('submit_values_callsOnSubmit', async () => {
    await renderForm();

    await fillAndSubmit();

    expect(onSubmit).toHaveBeenCalledWith({
      email: 'player@example.test',
      password: 'Abcdefghij1!',
    });
  });

  it('submit_emptyFields_showsErrorsWithoutCallingApi', async () => {
    await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));

    expect(await screen.findByText('Saisissez votre adresse e-mail.')).toBeTruthy();
    expect(screen.getByText('Saisissez votre mot de passe.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submit_emptyFields_focusesFirstInvalidField', async () => {
    await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Adresse e-mail'));
    });
  });

  it('submit_invalidCredentials_focusesTheFormAlert', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', title: 'Unauthorized' }),
    );
    await renderForm();

    await fillAndSubmit();

    const alert = await screen.findByRole('alert');
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
  });

  it('submit_invalidCredentials_announcesIdentifiantsInvalides', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', title: 'Unauthorized' }),
    );
    await renderForm();

    await fillAndSubmit();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Identifiants invalides.');
  });

  it('submit_bannedAccount_announcesReason', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({
        status: 403,
        code: 'ACCOUNT_BANNED',
        title: 'Forbidden',
        extensions: { reason: 'Triche' },
      }),
    );
    await renderForm();

    await fillAndSubmit();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Votre compte est banni. Motif : Triche.');
  });
});
