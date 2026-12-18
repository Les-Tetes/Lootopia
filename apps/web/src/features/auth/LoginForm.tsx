import { useForm } from '@tanstack/react-form';

import { FormAlert } from '@/components/ui/form-alert';

import { toAuthSubmitErrors } from './auth-errors';
import { loginSchema } from './auth-schemas';
import { clearSubmitError } from './clear-submit-error';
import { focusFirstError } from './focus-first-error';
import { SubmitButton, SwitchFormLink, TextInput } from './form-fields';

import type { LoginValues } from './auth-schemas';
import type { FormSubmitErrors } from '@/lib/form-errors';
import type { JSX } from 'react';

export interface LoginFormProperties {
  /**
  Opens the session; throws an `ApiError` when the API refuses it.
  */
  onSubmit: (values: LoginValues) => Promise<void>;
}

const FIELD_NAMES: readonly string[] = ['email', 'password'];

async function submitToApi(
  onSubmit: LoginFormProperties['onSubmit'],
  values: LoginValues,
): Promise<FormSubmitErrors | undefined> {
  try {
    await onSubmit(loginSchema.parse(values));
    return undefined;
  } catch (error: unknown) {
    return toAuthSubmitErrors(error, FIELD_NAMES);
  }
}

/**
Login form (CU1.2, mockup J02): « Identifiants invalides », or the reason of a sanction (RG-13).
*/
export function LoginForm({ onSubmit }: Readonly<LoginFormProperties>): JSX.Element {
  const form = useForm({
    defaultValues: { email: '', password: '' } satisfies LoginValues,
    validators: {
      onSubmit: loginSchema,
      onSubmitAsync: async ({ value }) => await submitToApi(onSubmit, value),
    },
    listeners: { onChange: clearSubmitError },
  });

  return (
    <form
      noValidate
      aria-label="Se connecter"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const formElement = event.currentTarget;
        void form.handleSubmit().then(() => {
          focusFirstError(formElement);
        });
      }}
    >
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(formError) => (typeof formError === 'string' ? <FormAlert message={formError} /> : null)}
      </form.Subscribe>
      <form.Field name="email">
        {(field) => (
          <TextInput field={field} label="Adresse e-mail" type="email" autoComplete="username" />
        )}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <TextInput
            field={field}
            label="Mot de passe"
            type="password"
            autoComplete="current-password"
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <SubmitButton
            isSubmitting={isSubmitting}
            label="Se connecter"
            pendingLabel="Connexion…"
          />
        )}
      </form.Subscribe>
      <SwitchFormLink question="Pas encore de compte ?" to="/register" label="Créer un compte" />
    </form>
  );
}
