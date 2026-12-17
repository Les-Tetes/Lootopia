/**
@jest-environment jsdom
*/
import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';

import { SubmitButton } from './form-fields';

describe('SubmitButton', () => {
  it('render_submitting_disablesButtonAndAnnouncesPendingLabel', () => {
    render(<SubmitButton isSubmitting label="Se connecter" pendingLabel="Connexion…" />);

    expect(screen.getByRole('button', { name: 'Connexion…' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Connexion…');
  });

  it('render_idle_keepsAnEmptyStatusRegion', () => {
    render(<SubmitButton isSubmitting={false} label="Se connecter" pendingLabel="Connexion…" />);

    expect(screen.getByRole('button', { name: 'Se connecter' }).hasAttribute('disabled')).toBe(
      false,
    );
    expect(screen.getByRole('status').textContent).toBe('');
  });
});
