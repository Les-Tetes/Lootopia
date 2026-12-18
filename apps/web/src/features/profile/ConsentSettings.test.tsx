/**
@jest-environment jsdom
*/
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';

import { ConsentSettings } from './ConsentSettings';
import { aProfile } from './profile-test-data';

import type { ConsentName, Profile } from './profile-api';

const onChange = jest.fn<(name: ConsentName, isGranted: boolean) => Promise<void>>();

// Geolocation granted, notification e-mails never chosen (off).
const STORED = aProfile().consents;
const WITHDRAWN_ELSEWHERE: Profile['consents'] = {
  geolocation: { granted: false, changedAt: '2026-03-15T10:00:00.000Z' },
  notificationsEmail: { granted: false, changedAt: null },
};

function geolocationSwitch(): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('switch', { name: /Position pendant les chasses/ });
}

function emailsSwitch(): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('switch', { name: /E-mails de notification/ });
}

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
  jest.clearAllMocks();
  onChange.mockResolvedValue();
});

describe('ConsentSettings: saving a choice', () => {
  it('toggle_saveSucceeds_callsOnChangeOnceAndAnnouncesTheSavedChoice', async () => {
    render(<ConsentSettings consents={STORED} onChange={onChange} />);

    await userEvent.click(geolocationSwitch());

    expect(onChange.mock.calls).toEqual([['geolocation', false]]);
    expect(
      await screen.findByText('Position pendant les chasses : désactivé, choix enregistré.'),
    ).toBe(screen.getByRole('status'));
  });

  it('toggle_whileSaving_switchesAreBusyKeepTheStoredValueAndIgnoreClicks', async () => {
    onChange.mockImplementation(slowSave);
    render(<ConsentSettings consents={STORED} onChange={onChange} />);

    await userEvent.click(geolocationSwitch());
    await userEvent.click(emailsSwitch());

    expect(geolocationSwitch().getAttribute('aria-busy')).toBe('true');
    expect(emailsSwitch().getAttribute('aria-disabled')).toBe('true');
    expect(geolocationSwitch().checked).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('toggle_saveFails_showsTheStoredChoiceAndTheFailureMessage', async () => {
    onChange.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', title: 'Internal Server Error' }),
    );
    render(<ConsentSettings consents={STORED} onChange={onChange} />);

    await userEvent.click(emailsSwitch());

    expect(
      await screen.findByText(
        'Votre choix n’a pas pu être confirmé. L’interrupteur montre le choix enregistré : réessayez si besoin.',
      ),
    ).toBe(screen.getByRole('status'));
    expect(emailsSwitch().checked).toBe(false);
    await waitFor(() => {
      expect(emailsSwitch().getAttribute('aria-busy')).toBe('false');
    });
  });
});

describe('ConsentSettings: choices stored elsewhere', () => {
  it('rerender_choiceWithdrawnElsewhere_showsItAndSendsNothing', () => {
    const { rerender } = render(<ConsentSettings consents={STORED} onChange={onChange} />);

    rerender(<ConsentSettings consents={WITHDRAWN_ELSEWHERE} onChange={onChange} />);

    expect(geolocationSwitch().checked).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('toggle_afterWithdrawnElsewhere_grantsOnlyOnANewClick', async () => {
    const { rerender } = render(<ConsentSettings consents={STORED} onChange={onChange} />);
    rerender(<ConsentSettings consents={WITHDRAWN_ELSEWHERE} onChange={onChange} />);

    await userEvent.click(geolocationSwitch());

    expect(onChange.mock.calls).toEqual([['geolocation', true]]);
  });
});

describe('ConsentSettings: information', () => {
  it('render_texts_stateOptInImmediateSavePurposesRetentionAndWithdrawal', () => {
    render(<ConsentSettings consents={STORED} onChange={onChange} />);

    expect(screen.getByText(/Désactivés tant que vous ne les activez pas/).textContent).toMatch(
      /retirer chaque accord ici à tout moment\. Chaque choix est enregistré dès que vous le changez\./,
    );
    expect(screen.getByText(/traiter une éventuelle contestation/).textContent).toMatch(
      /30 jours après la fin de la partie/,
    );
  });
});
