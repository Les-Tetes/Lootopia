/**
@jest-environment jsdom
*/
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';

import { aProfile } from './profile-test-data';
import { ProfileForm } from './ProfileForm';

import type { ProfileChanges } from './profile-api';
import type { JSX } from 'react';

const onSubmit = jest.fn<(changes: ProfileChanges) => Promise<void>>();
const onSaved = jest.fn<() => void>();

// The form blocks the navigation of the router: it renders inside one, with a link to leave.
async function renderForm(): Promise<void> {
  const rootRoute = createRootRoute();
  const formRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: (): JSX.Element => (
      <>
        <Link to="/hunts">Quitter</Link>
        <ProfileForm profile={aProfile()} onSubmit={onSubmit} onSaved={onSaved} />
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

async function replaceNickname(nickname: string): Promise<void> {
  await userEvent.clear(screen.getByLabelText('Pseudo'));
  await userEvent.type(screen.getByLabelText('Pseudo'), nickname);
}

async function save(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
}

function checkbox(name: RegExp): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('checkbox', { name });
}

beforeEach(() => {
  jest.clearAllMocks();
  onSubmit.mockResolvedValue();
});

describe('ProfileForm: input', () => {
  it('render_profile_prefillsNicknameReadOnlyEmailAndPreferences', async () => {
    await renderForm();

    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Explorateur');
    const email = screen.getByLabelText<HTMLInputElement>('Adresse e-mail');
    expect(email.value).toBe('joueur@example.test');
    expect(email.readOnly).toBe(true);
    expect(checkbox(/Position pendant les chasses/).checked).toBe(true);
    expect(checkbox(/E-mails de notification/).checked).toBe(false);
  });

  it('submit_changedNickname_callsOnSubmitWithTheChangeOnlyThenOnSaved', async () => {
    await renderForm();
    await replaceNickname('Pirate');

    await save();

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(onSubmit).toHaveBeenCalledWith({ nickname: 'Pirate' });
  });

  it('submit_invalidNickname_linksTheErrorAndFocusesTheField', async () => {
    await renderForm();
    await replaceNickname('ab');

    await save();

    const nickname = screen.getByLabelText('Pseudo');
    await waitFor(() => {
      expect(document.activeElement).toBe(nickname);
    });
    expect(nickname.getAttribute('aria-invalid')).toBe('true');
    const error = screen.getByRole('alert');
    expect(error.textContent).toMatch(/3/);
    expect(nickname.getAttribute('aria-describedby')).toContain(error.id);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('upload_gifAvatar_recallsFormatsAndSize', async () => {
    await renderForm();
    const gif = new File(['gif'], 'avatar.gif', { type: 'image/gif' });
    // `accept` is a hint for the picker: the user can still choose another file.
    await userEvent.upload(screen.getByLabelText('Avatar'), gif, { applyAccept: false });

    await save();

    expect(
      await screen.findByText('L’avatar doit être une image JPEG, PNG ou WebP de 5 Mo au plus.'),
    ).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('ProfileForm: API refusals', () => {
  it('submit_nicknameTaken_showsFieldErrorAndKeepsTheOtherInputs', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 409, code: 'NICKNAME_TAKEN', title: 'Conflict' }),
    );
    await renderForm();
    await replaceNickname('Pris');
    await userEvent.click(checkbox(/E-mails de notification/));

    await save();

    expect(await screen.findByText('Ce pseudo est déjà utilisé.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Pris');
    expect(checkbox(/E-mails de notification/).checked).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('submit_imageRefusedByTheApi_recallsFormatsAndSize', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 400, code: 'INVALID_IMAGE', title: 'Bad Request' }),
    );
    await renderForm();
    const fakePng = new File(['not an image'], 'avatar.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Avatar'), fakePng);

    await save();

    expect(
      await screen.findByText('L’avatar doit être une image JPEG, PNG ou WebP de 5 Mo au plus.'),
    ).toBeTruthy();
  });
});

describe('ProfileForm: leaving', () => {
  it('leave_unchangedForm_leavesWithoutConfirmation', async () => {
    await renderForm();

    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));

    expect(await screen.findByRole('heading', { name: 'Ailleurs' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('leave_changedForm_asksAndContinuingKeepsTheInput', async () => {
    await renderForm();
    await replaceNickname('Pirate');
    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Abandonner les modifications en cours ?',
    });
    expect(document.activeElement?.textContent).toBe('Continuer la saisie');

    await userEvent.click(screen.getByRole('button', { name: 'Continuer la saisie' }));

    expect(dialog.isConnected).toBe(false);
    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Pirate');
  });

  it('leave_changedFormAndAbandon_leaves', async () => {
    await renderForm();
    await userEvent.click(checkbox(/Position pendant les chasses/));
    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }));

    expect(await screen.findByRole('heading', { name: 'Ailleurs' })).toBeTruthy();
  });
});
