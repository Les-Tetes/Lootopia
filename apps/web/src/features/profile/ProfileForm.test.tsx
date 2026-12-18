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

import { PartialSaveError } from './profile-api';
import { aProfile } from './profile-test-data';
import { ProfileForm } from './ProfileForm';

import type { ProfileChanges } from './profile-api';
import type { JSX } from 'react';

const onSubmit = jest.fn<(changes: ProfileChanges) => Promise<void>>();
const onSaved = jest.fn<(wasChanged: boolean) => void>();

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

function consentSwitch(name: RegExp): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('switch', { name });
}

const revokeObjectURL = jest.fn<(url: string) => void>();

beforeEach(() => {
  jest.clearAllMocks();
  onSubmit.mockResolvedValue();
  // jsdom has no object URLs.
  let previewCount = 0;
  Object.assign(URL, {
    createObjectURL: () => `blob:preview-${String(++previewCount)}`,
    revokeObjectURL,
  });
});

describe('ProfileForm: input', () => {
  it('render_profile_prefillsNicknameReadOnlyEmailAndPreferences', async () => {
    await renderForm();

    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Explorateur');
    const email = screen.getByLabelText<HTMLInputElement>('Adresse e-mail');
    expect(email.value).toBe('joueur@example.test');
    expect(email.readOnly).toBe(true);
    expect(consentSwitch(/Position pendant les chasses/).checked).toBe(true);
    expect(consentSwitch(/E-mails de notification/).checked).toBe(false);
  });

  it('submit_changedNickname_callsOnSubmitWithTheChangeOnlyThenOnSaved', async () => {
    await renderForm();
    await replaceNickname('Pirate');

    await save();

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(true);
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
    await userEvent.click(consentSwitch(/E-mails de notification/));

    await save();

    expect(await screen.findByText('Ce pseudo est déjà utilisé.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Pris');
    expect(consentSwitch(/E-mails de notification/).checked).toBe(true);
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
    await userEvent.click(consentSwitch(/Position pendant les chasses/));
    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }));

    expect(await screen.findByRole('heading', { name: 'Ailleurs' })).toBeTruthy();
  });
});

describe('ProfileForm: consents and avatar', () => {
  it('render_consent_isASwitchDescribedByWhatItIsFor', async () => {
    await renderForm();

    const geolocation = consentSwitch(/Position pendant les chasses/);
    const description = screen.getByText(/étapes de position/);
    expect(geolocation.getAttribute('aria-describedby')).toBe(description.id);
    await userEvent.click(geolocation);
    expect(geolocation.checked).toBe(false);
  });

  it('upload_validImage_showsThePreviewAndTheCropHint', async () => {
    await renderForm();
    expect(screen.queryByAltText('Aperçu du nouvel avatar')).toBeNull();

    await userEvent.upload(
      screen.getByLabelText('Avatar'),
      new File(['png'], 'avatar.png', { type: 'image/png' }),
    );

    expect(screen.getByAltText('Aperçu du nouvel avatar').getAttribute('src')).toBe(
      'blob:preview-1',
    );
    expect(screen.getByText(/réduite à 256 px/)).toBeTruthy();
  });

  it('upload_gifAvatar_showsNoPreview', async () => {
    await renderForm();

    await userEvent.upload(
      screen.getByLabelText('Avatar'),
      new File(['gif'], 'avatar.gif', { type: 'image/gif' }),
      { applyAccept: false },
    );

    expect(screen.queryByAltText('Aperçu du nouvel avatar')).toBeNull();
  });

  it('upload_anotherImage_releasesThePreviousPreview', async () => {
    await renderForm();
    const input = screen.getByLabelText('Avatar');
    await userEvent.upload(input, new File(['a'], 'a.png', { type: 'image/png' }));

    await userEvent.upload(input, new File(['b'], 'b.png', { type: 'image/png' }));

    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
  });
});

describe('ProfileForm: saving', () => {
  it('submit_nothingChanged_callsOnSavedWithoutChange', async () => {
    await renderForm();

    await save();

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(false);
    });
  });

  it('submit_nicknameSavedThenImageRefused_saysWhatIsSavedAndLinksTheImageError', async () => {
    onSubmit.mockRejectedValue(
      new PartialSaveError(
        new ApiError({ status: 400, code: 'INVALID_IMAGE', title: 'Bad Request' }),
        ['nickname'],
      ),
    );
    await renderForm();
    await replaceNickname('Pirate');
    await userEvent.upload(
      screen.getByLabelText('Avatar'),
      new File(['png'], 'avatar.png', { type: 'image/png' }),
    );

    await save();

    expect(await screen.findByText(/Déjà enregistré : le pseudo\./)).toBeTruthy();
    expect(screen.getByLabelText('Avatar').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Pirate');
    expect(onSaved).not.toHaveBeenCalled();
  });
});

async function openTheDialog(): Promise<HTMLElement> {
  await renderForm();
  await replaceNickname('Pirate');
  const link = screen.getByRole('link', { name: 'Quitter' });
  link.focus();
  await userEvent.click(link);
  return await screen.findByRole('alertdialog');
}

describe('ProfileForm: leaving with the keyboard', () => {
  it('dialog_opened_hasTheFocusOnContinueAndTheOtherContentInert', async () => {
    const dialog = await openTheDialog();

    expect(document.activeElement?.textContent).toBe('Continuer la saisie');
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    const others = [...document.body.children].filter((child) => !child.contains(dialog));
    expect(others.every((child) => child.hasAttribute('inert'))).toBe(true);
  });

  it('dialog_escape_keepsTheInputAndReturnsTheFocusToTheLink', async () => {
    await openTheDialog();

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Pirate');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Quitter' }));
    expect(document.querySelector('[inert]')).toBeNull();
  });

  it('dialog_tabOnTheLastButton_goesBackToTheFirst', async () => {
    await openTheDialog();

    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('Abandonner');
    await userEvent.tab();

    expect(document.activeElement?.textContent).toBe('Continuer la saisie');
  });

  it('dialog_shiftTabOnTheFirstButton_goesToTheLast', async () => {
    await openTheDialog();

    await userEvent.tab({ shift: true });

    expect(document.activeElement?.textContent).toBe('Abandonner');
  });
});
