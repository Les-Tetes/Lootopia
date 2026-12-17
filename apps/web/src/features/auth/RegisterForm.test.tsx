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

import { RegisterForm } from './RegisterForm';

import type { RegisterValues } from './auth-schemas';
import type { JSX } from 'react';

const onSubmit = jest.fn<(values: RegisterValues) => Promise<void>>();

// The form holds a <Link>: it renders inside a router.
async function renderForm(): Promise<void> {
  const rootRoute = createRootRoute();
  const formRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: (): JSX.Element => <RegisterForm onSubmit={onSubmit} />,
  });
  const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login' });
  const router = createRouter({
    routeTree: rootRoute.addChildren([formRoute, loginRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByLabelText('Adresse e-mail');
}

async function fillTextFields(password: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Adresse e-mail'), 'player@example.test');
  await user.type(screen.getByLabelText('Pseudo'), 'Explorer');
  await user.type(screen.getByLabelText('Mot de passe'), password);
}

async function fill(password: string): Promise<void> {
  await fillTextFields(password);
  await userEvent.click(screen.getByLabelText('J’accepte les conditions générales d’utilisation'));
  await userEvent.click(screen.getByLabelText('Je déclare avoir au moins 15 ans'));
}

async function submit(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
}

beforeEach(() => {
  onSubmit.mockResolvedValue(undefined);
});

describe('RegisterForm: input', () => {
  it('render_showsDataNoticeWithPurposeAndRetention', async () => {
    await renderForm();

    const notice = screen.getByText(/servent à gérer votre compte/);
    expect(notice.textContent).toContain('conditions générales d’utilisation');
    expect(notice.textContent).toContain('après 24 mois sans connexion');
    expect(notice.textContent).toContain('sécuriser votre accès');
    expect(notice.textContent).toContain('purgées 7 jours après');
  });

  it('submit_validValues_callsOnSubmit', async () => {
    await renderForm();
    await fill('Abcdefghij1!');

    await submit();

    expect(onSubmit).toHaveBeenCalledWith({
      email: 'player@example.test',
      nickname: 'Explorer',
      password: 'Abcdefghij1!',
      acceptTerms: true,
      confirmMinimumAge: true,
    });
  });

  it('type_password_marksMetAndMissingCriteria', async () => {
    await renderForm();

    await userEvent.type(screen.getByLabelText('Mot de passe'), 'Abc1');

    expect(screen.getByText('une majuscule').closest('li')?.dataset['met']).toBe('true');
    expect(screen.getByText('un caractère spécial').closest('li')?.dataset['met']).toBe('false');
    expect(screen.getByLabelText('Mot de passe').getAttribute('aria-describedby')).toBeTruthy();
  });

  it('submit_weakPassword_announcesMissingCriteria', async () => {
    await renderForm();
    await fill('abcdefghijkl');

    await submit();

    expect(
      await screen.findByText(
        'Il manque au mot de passe : une majuscule, un chiffre, un caractère spécial.',
      ),
    ).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submit_emptyFields_focusesFirstInvalidField', async () => {
    await renderForm();

    await submit();

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Adresse e-mail'));
    });
  });

  it('submit_termsAndAgeUnchecked_showsBothErrors', async () => {
    await renderForm();
    await fillTextFields('Abcdefghij1!');

    await submit();

    expect(
      await screen.findByText(
        'Acceptez les conditions générales d’utilisation pour créer un compte.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Le compte est réservé aux personnes d’au moins 15 ans.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('RegisterForm: API errors', () => {
  it('submit_nicknameTaken_showsFieldErrorAndKeepsInputs', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 409, code: 'NICKNAME_TAKEN', title: 'Conflict' }),
    );
    await renderForm();
    await fill('Abcdefghij1!');

    await submit();

    expect(await screen.findByText('Ce pseudo est déjà utilisé.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Adresse e-mail').value).toBe(
      'player@example.test',
    );
    expect(screen.getByLabelText<HTMLInputElement>('Mot de passe').value).toBe('Abcdefghij1!');
    expect(
      screen.getByLabelText<HTMLInputElement>('Je déclare avoir au moins 15 ans').checked,
    ).toBe(true);
  });

  it('submit_emailRefused_showsMessageInvitingToLogIn', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 409, code: 'REGISTRATION_REFUSED', title: 'Conflict' }),
    );
    await renderForm();
    await fill('Abcdefghij1!');

    await submit();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('connectez-vous');
  });
});
