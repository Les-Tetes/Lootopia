/**
@jest-environment jsdom
*/
import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';

import { PartialSaveError } from './profile-api';
import {
  consentSwitch,
  onSaved,
  onSubmit,
  renderForm,
  replaceNickname,
  resetFormMocks,
  save,
} from './profile-form-harness';

beforeEach(() => {
  resetFormMocks();
});

async function refetchWithTheConsentWithdrawn(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Recharger' }));
}

async function storeProfile(label: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: label }));
}

const NICKNAME_TAKEN_AFTER_PREFERENCES = new PartialSaveError(
  new ApiError({ status: 409, code: 'NICKNAME_TAKEN', title: 'Conflict' }),
  ['preferences'],
);

describe('ProfileForm: consents changed elsewhere', () => {
  it('submit_consentWithdrawnElsewhereWhileFormTouched_doesNotResendIt', async () => {
    await renderForm();
    await replaceNickname('Pirate');
    await refetchWithTheConsentWithdrawn();

    await save();

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(true);
    });
    expect(onSubmit).toHaveBeenCalledWith({ nickname: 'Pirate' });
  });

  it('submit_consentTurnedOnAfterWithdrawnElsewhere_sendsTheGrant', async () => {
    await renderForm();
    await replaceNickname('Pirate');
    await refetchWithTheConsentWithdrawn();
    await userEvent.click(consentSwitch(/Position pendant les chasses/));

    await save();

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ nickname: 'Pirate', geolocation: true });
    });
  });

  it('render_privacySection_statesPurposesRetentionAndWithdrawal', async () => {
    await renderForm();

    expect(screen.getByText(/traiter une éventuelle contestation/).textContent).toMatch(
      /30 jours après la fin de la partie/,
    );
    expect(screen.getByText(/retirer chaque accord ici à tout moment/)).toBeTruthy();
  });
});

describe('ProfileForm: consent switches kept in step with the stored profile', () => {
  it('render_consentWithdrawnElsewhereWhileFormTouched_showsSwitchOff', async () => {
    await renderForm();
    await replaceNickname('Pirate');

    await refetchWithTheConsentWithdrawn();

    expect(consentSwitch(/Position pendant les chasses/).checked).toBe(false);
  });

  it('submit_consentSavedInPartialSaveThenWithdrawnElsewhere_doesNotResendIt', async () => {
    onSubmit.mockRejectedValueOnce(NICKNAME_TAKEN_AFTER_PREFERENCES);
    await renderForm();
    await userEvent.click(consentSwitch(/E-mails de notification/));
    await replaceNickname('Pris');
    await save();
    await screen.findByText(/Déjà enregistré : les préférences/);
    await storeProfile('E-mails enregistrés');
    await storeProfile('E-mails retirés ailleurs');
    await replaceNickname('Pirate');

    await save();

    await waitFor(() => {
      expect(onSubmit).toHaveBeenLastCalledWith({ nickname: 'Pirate' });
    });
    expect(consentSwitch(/E-mails de notification/).checked).toBe(false);
  });

  it('submit_pendingConsentActThenRefetchWithUnchangedValue_keepsAndSendsIt', async () => {
    await renderForm();
    await userEvent.click(consentSwitch(/E-mails de notification/));
    await refetchWithTheConsentWithdrawn();

    await save();

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ notificationsEmail: true });
    });
    expect(consentSwitch(/E-mails de notification/).checked).toBe(true);
  });
});

describe('ProfileForm: a consent stored later wins over an older act or answer', () => {
  it('submit_consentToggledOffThenOnThenWithdrawnElsewhere_doesNotResendIt', async () => {
    await renderForm();
    await userEvent.click(consentSwitch(/Position pendant les chasses/));
    await userEvent.click(consentSwitch(/Position pendant les chasses/));
    await refetchWithTheConsentWithdrawn();
    await replaceNickname('Pirate');

    await save();

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ nickname: 'Pirate' });
    });
    expect(consentSwitch(/Position pendant les chasses/).checked).toBe(false);
  });

  it('submit_consentActThenChangedElsewhereLater_dropsTheAct', async () => {
    await renderForm();
    await userEvent.click(consentSwitch(/E-mails de notification/));
    await storeProfile('E-mails retirés ailleurs');
    await replaceNickname('Pirate');

    await save();

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({ nickname: 'Pirate' });
    });
    expect(consentSwitch(/E-mails de notification/).checked).toBe(false);
  });

  it('render_staleProfileAfterSavedConsent_keepsTheSavedChoice', async () => {
    await renderForm();
    await storeProfile('E-mails enregistrés');

    await storeProfile('Ancien profil');

    expect(consentSwitch(/E-mails de notification/).checked).toBe(true);
  });
});
