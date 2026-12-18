/**
@jest-environment jsdom
*/
import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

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

  it('submit_consentToggledOffThenOnWhileStoredOff_sendsTheGrant', async () => {
    await renderForm();
    await replaceNickname('Pirate');
    await refetchWithTheConsentWithdrawn();
    await userEvent.click(consentSwitch(/Position pendant les chasses/));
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
