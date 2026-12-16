/**
@jest-environment jsdom
*/
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { ApiError } from '@/lib/api-error';
import { UNEXPECTED_ERROR_MESSAGE } from '@/lib/form-errors';

import { ReferenceForm } from './ReferenceForm';

import type { ReferenceFormValues } from './reference-form-schema';

const emailTakenError = new ApiError({
  status: 409,
  code: 'EMAIL_TAKEN',
  title: 'Conflit',
  errors: [{ field: 'email', message: 'Adresse déjà utilisée.' }],
});

const onSubmit = jest.fn<(values: ReferenceFormValues) => Promise<void>>();

async function fillAndSubmit(email: string, nickname: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Adresse e-mail'), email);
  await user.type(screen.getByLabelText('Pseudo'), nickname);
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
}

beforeEach(() => {
  onSubmit.mockResolvedValue(undefined);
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
    onSubmit.mockRejectedValue(emailTakenError);
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    const emailInput = screen.getByLabelText('Adresse e-mail');
    expect(await screen.findByText('Adresse déjà utilisée.')).toBeTruthy();
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
  });

  it('submit_apiErrorWithoutFieldErrors_showsFormAlertWithDetail', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({
        status: 403,
        code: 'FORBIDDEN',
        title: 'Accès refusé',
        detail: 'Votre compte est suspendu.',
      }),
    );
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Votre compte est suspendu.');
  });
});

describe('ReferenceForm unexpected cases', () => {
  it('submit_nonApiError_showsGenericFormAlert', async () => {
    onSubmit.mockRejectedValue(new TypeError('Unexpected token'));
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(UNEXPECTED_ERROR_MESSAGE);
  });

  it('change_afterApiFieldError_removesFieldError', async () => {
    onSubmit.mockRejectedValue(emailTakenError);
    render(<ReferenceForm onSubmit={onSubmit} />);
    await fillAndSubmit('player@example.test', 'Explorer');
    await screen.findByText('Adresse déjà utilisée.');

    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'm');

    expect(screen.queryByText('Adresse déjà utilisée.')).toBeNull();
    expect(screen.getByLabelText('Adresse e-mail').getAttribute('aria-invalid')).toBe('false');
  });

  it('change_field_callsOnEdit', async () => {
    const onEdit = jest.fn();
    render(<ReferenceForm onSubmit={onSubmit} onEdit={onEdit} />);

    await userEvent.type(screen.getByLabelText('Pseudo'), 'a');

    expect(onEdit).toHaveBeenCalled();
  });

  it('submit_apiErrorOnUnknownField_showsMessageInFormAlert', async () => {
    onSubmit.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        title: 'Invalid',
        detail: 'Données invalides.',
        errors: [{ field: 'address.zip', message: 'Code postal invalide.' }],
      }),
    );
    render(<ReferenceForm onSubmit={onSubmit} />);

    await fillAndSubmit('player@example.test', 'Explorer');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Données invalides. Code postal invalide.');
  });
});
