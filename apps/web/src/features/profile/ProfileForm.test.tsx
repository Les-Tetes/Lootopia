/**
@jest-environment jsdom
*/
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';

import { PartialSaveError } from './profile-api';
import {
  consentSwitch,
  onConsentChange,
  onSaved,
  onSubmit,
  renderForm,
  replaceNickname,
  resetFormMocks,
  revokeObjectURL,
  save,
} from './profile-form-harness';

// Saves still running when the test looks: each one ends when the test is over.
const runningSaves: (() => void)[] = [];

async function slowSave(): Promise<void> {
  await new Promise<void>((resolve) => {
    runningSaves.push(resolve);
  });
}

afterEach(() => {
  for (const endSave of runningSaves.splice(0)) {
    endSave();
  }
});

beforeEach(() => {
  resetFormMocks();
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

    await save();

    expect(await screen.findByText('Ce pseudo est déjà utilisé.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Pseudo').value).toBe('Pris');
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
    await replaceNickname('Pirate');
    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }));

    expect(await screen.findByRole('heading', { name: 'Ailleurs' })).toBeTruthy();
  });
});

describe('ProfileForm: consents', () => {
  it('render_consent_isASwitchDescribedByWhatItIsFor', async () => {
    await renderForm();

    const geolocation = consentSwitch(/Position pendant les chasses/);
    const description = screen.getByText(/étape de position/);
    expect(geolocation.getAttribute('aria-describedby')).toBe(description.id);
  });
});

describe('ProfileForm: consents saved at once', () => {
  it('toggle_consent_savesItAtOnceWithoutTheForm', async () => {
    await renderForm();

    await userEvent.click(consentSwitch(/Position pendant les chasses/));

    expect(onConsentChange).toHaveBeenCalledWith('geolocation', false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submit_afterConsentToggle_sendsOnlyTheNickname', async () => {
    await renderForm();
    await userEvent.click(consentSwitch(/E-mails de notification/));
    await replaceNickname('Pirate');

    await save();

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ nickname: 'Pirate' });
    });
  });

  it('leave_whileConsentSaving_asksConfirmation', async () => {
    onConsentChange.mockImplementation(slowSave);
    await renderForm();
    await userEvent.click(consentSwitch(/Position pendant les chasses/));

    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));

    expect(
      await screen.findByRole('alertdialog', { name: 'Abandonner les modifications en cours ?' }),
    ).toBeTruthy();
  });

  it('render_whileConsentSaving_saveButtonIsDisabled', async () => {
    onConsentChange.mockImplementation(slowSave);
    await renderForm();

    await userEvent.click(consentSwitch(/Position pendant les chasses/));

    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Enregistrement…' }).disabled,
    ).toBe(true);
  });

  it('leave_afterConsentToggleOnly_leavesWithoutConfirmation', async () => {
    await renderForm();
    await userEvent.click(consentSwitch(/E-mails de notification/));

    await userEvent.click(screen.getByRole('link', { name: 'Quitter' }));

    expect(await screen.findByRole('heading', { name: 'Ailleurs' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('ProfileForm: avatar', () => {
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
