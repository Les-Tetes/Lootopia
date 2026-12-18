import { useForm } from '@tanstack/react-form';
import { useId } from 'react';

import { FormAlert } from '@/components/ui/form-alert';

import { toAuthSubmitErrors } from './auth-errors';
import { registerSchema } from './auth-schemas';
import { clearSubmitError } from './clear-submit-error';
import { focusFirstError } from './focus-first-error';
import { CheckboxInput, SubmitButton, SwitchFormLink, TextInput } from './form-fields';
import { PasswordCriteriaList } from './PasswordCriteriaList';

import type { RegisterValues } from './auth-schemas';
import type { FormSubmitErrors } from '@/lib/form-errors';
import type { AnyFieldApi } from '@tanstack/react-form';
import type { JSX } from 'react';

export interface RegisterFormProperties {
  /**
  Creates the account; throws an `ApiError` when the API refuses it.
  */
  onSubmit: (values: RegisterValues) => Promise<void>;
}

const FIELD_NAMES: readonly string[] = [
  'email',
  'nickname',
  'password',
  'acceptTerms',
  'confirmMinimumAge',
];

const DEFAULT_VALUES: RegisterValues = {
  email: '',
  nickname: '',
  password: '',
  acceptTerms: false,
  confirmMinimumAge: false,
};

async function submitToApi(
  onSubmit: RegisterFormProperties['onSubmit'],
  values: RegisterValues,
): Promise<FormSubmitErrors | undefined> {
  try {
    await onSubmit(registerSchema.parse(values));
    return undefined;
  } catch (error: unknown) {
    return toAuthSubmitErrors(error, FIELD_NAMES);
  }
}

// Password field with the RG-01 criteria under it, read with the field.
function PasswordInput({ field }: Readonly<{ field: AnyFieldApi }>): JSX.Element {
  const criteriaId = useId();
  return (
    <div className="flex flex-col gap-2">
      <TextInput
        field={field}
        label="Mot de passe"
        type="password"
        autoComplete="new-password"
        describedBy={criteriaId}
      />
      <PasswordCriteriaList id={criteriaId} password={String(field.state.value)} />
    </div>
  );
}

/**
Sign-up form (CU1.1, mockup J02): e-mail, nickname, password with its criteria (RG-01), terms of use
and minimum age (RG-19). A refused submit keeps every input.
*/
export function RegisterForm({ onSubmit }: Readonly<RegisterFormProperties>): JSX.Element {
  const form = useForm({
    defaultValues: DEFAULT_VALUES,
    validators: {
      onSubmit: registerSchema,
      onSubmitAsync: async ({ value }) => await submitToApi(onSubmit, value),
    },
    listeners: { onChange: clearSubmitError },
  });

  return (
    <form
      noValidate
      aria-label="Créer un compte"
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
          <TextInput field={field} label="Adresse e-mail" type="email" autoComplete="email" />
        )}
      </form.Field>
      <form.Field name="nickname">
        {(field) => <TextInput field={field} label="Pseudo" autoComplete="nickname" />}
      </form.Field>
      <form.Field name="password">{(field) => <PasswordInput field={field} />}</form.Field>
      <form.Field name="acceptTerms">
        {(field) => (
          <CheckboxInput field={field} label="J’accepte les conditions générales d’utilisation" />
        )}
      </form.Field>
      <form.Field name="confirmMinimumAge">
        {(field) => <CheckboxInput field={field} label="Je déclare avoir au moins 15 ans" />}
      </form.Field>
      <DataNotice />
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <SubmitButton
            isSubmitting={isSubmitting}
            label="Créer mon compte"
            pendingLabel="Création…"
          />
        )}
      </form.Subscribe>
      <SwitchFormLink question="Déjà un compte ?" to="/login" label="Se connecter" />
    </form>
  );
}

/**
Information given when the data is collected (GDPR art. 13), taken from cahier § 8.7. The CGU and the
privacy policy have no page yet: their links come with them.
*/
function DataNotice(): JSX.Element {
  return (
    <p className="text-sm text-muted-foreground">
      Votre adresse e-mail, votre pseudo et votre mot de passe (conservé sous forme hachée) servent
      à gérer votre compte et votre accès au jeu, en application des conditions générales
      d’utilisation. Ils sont conservés tant que le compte existe, puis anonymisés à sa suppression
      ou après 24 mois sans connexion. Les données de session (dont le navigateur utilisé) servent à
      sécuriser votre accès, au titre de notre intérêt légitime, et sont purgées 7 jours après leur
      expiration ou leur révocation.
    </p>
  );
}
