/**
@jest-environment jsdom
*/
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';

import { ReferenceForm } from './ReferenceForm';

const onSubmit = jest.fn<Promise<void>, [{ email: string; nickname: string }]>();

async function fillAndSubmit(email: string, nickname: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Adresse e-mail'), email);
  await user.type(screen.getByLabelText('Pseudo'), nickname);
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
}

beforeEach(() => {
  onSubmit.mockResolvedValue();
});

describe('ReferenceForm', () => {
  it('submit_invalidEmailAndShortNickname_showsFieldErrorsAndDoesNotCallOnSubmit', async () => {
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('not-an-email', 'ab');

    expect(await screen.findByText('Saisissez une adresse e-mail valide.')).toBeTruthy();
    expect(screen.getByText('Le pseudo doit contenir au moins 3 caractères.')).toBeTruthy();
    expect(screen.getByLabelText('Adresse e-mail').getAttribute('aria-invalid')).toBe('true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submit_validValues_callsOnSubmitWithValues', async () => {
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    expect(onSubmit).toHaveBeenCalledWith({ email: 'player@example.test', nickname: 'Explorer' });
  });

  it('submit_apiValidationError_showsServerErrorUnderField', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'EMAIL_TAKEN',
        title: 'Conflit',
        errors: [{ field: 'email', message: 'Adresse déjà utilisée.' }],
      }),
    );
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    const emailInput = screen.getByLabelText('Adresse e-mail');
    expect(await screen.findByText('Adresse déjà utilisée.')).toBeTruthy();
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
  });

  it('submit_apiErrorWithoutFieldErrors_showsFormAlertWithDetail', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({ status: 403, code: 'FORBIDDEN', title: 'Accès refusé', detail: 'Votre compte est suspendu.' }),
    );
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Votre compte est suspendu.');
  });
});
