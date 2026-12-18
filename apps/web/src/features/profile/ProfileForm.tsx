import { useForm } from '@tanstack/react-form';
import { useId } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NICKNAME_TAKEN_MESSAGE } from '@/features/auth/auth-errors';
import { clearSubmitError } from '@/features/auth/clear-submit-error';
import { focusFirstError } from '@/features/auth/focus-first-error';
import { CheckboxInput, SubmitButton, TextInput } from '@/features/auth/form-fields';
import { ApiError } from '@/lib/api-error';
import { errorMessage, toFormSubmitErrors } from '@/lib/form-errors';

import { AVATAR_RULES_MESSAGE, changesFrom, initialValues, profileSchema } from './profile-schema';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

import type { Profile, ProfileChanges } from './profile-api';
import type { ProfileValues } from './profile-schema';
import type { FormSubmitErrors } from '@/lib/form-errors';
import type { AnyFieldApi } from '@tanstack/react-form';
import type { JSX, ReactNode } from 'react';

export interface ProfileFormProperties {
  profile: Profile;
  /**
  Saves the changes; throws an `ApiError` when the API refuses them.
  */
  onSubmit: (changes: ProfileChanges) => Promise<void>;
  /**
  Called once the changes are saved; it leaves the form with `ignoreBlocker` (nothing left to lose).
  */
  onSaved: () => void;
}

const GEOLOCATION_LABEL =
  'Position pendant les chasses (utilisée seulement en jeu, pour valider les étapes)';
const NOTIFICATIONS_EMAIL_LABEL = 'E-mails de notification facultatifs (rappels et réponses)';

const FIELD_NAMES: readonly string[] = ['nickname', 'avatar', 'geolocation', 'notificationsEmail'];

function toProfileSubmitErrors(error: unknown): FormSubmitErrors {
  if (error instanceof ApiError && error.code === 'NICKNAME_TAKEN') {
    return { fields: { nickname: NICKNAME_TAKEN_MESSAGE } };
  }
  if (error instanceof ApiError && error.code === 'INVALID_IMAGE') {
    return { fields: { avatar: AVATAR_RULES_MESSAGE } };
  }
  return toFormSubmitErrors(error, FIELD_NAMES);
}

// Image file of the avatar, with the accepted formats and size read with the field.
function AvatarInput({ field }: Readonly<{ field: AnyFieldApi }>): JSX.Element {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const error = field.state.meta.errors
    .map((item) => errorMessage(item))
    .find((message) => message !== undefined);
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={inputId}>Avatar</Label>
      <input
        id={inputId}
        name="avatar"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? hintId : `${errorId} ${hintId}`}
        className="min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-border file:bg-surface file:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onChange={(event) => {
          field.handleChange(event.target.files?.[0] ?? null);
        }}
        onBlur={field.handleBlur}
      />
      {error === undefined ? null : (
        <p id={errorId} role="alert" className="text-sm text-refuse">
          {error}
        </p>
      )}
      <p id={hintId} className="text-sm text-muted-foreground">
        JPEG, PNG ou WebP, 5 Mo au plus.
      </p>
    </div>
  );
}

// The e-mail address is shown here, not changed (its change, with a confirmation link, is P001-018).
function EmailDisplay({ email }: Readonly<{ email: string }>): JSX.Element {
  const inputId = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={inputId}>Adresse e-mail</Label>
      <Input id={inputId} type="email" value={email} readOnly className="bg-muted" />
    </div>
  );
}

function SaveButton({ isSubmitting }: Readonly<{ isSubmitting: boolean }>): JSX.Element {
  return (
    <SubmitButton isSubmitting={isSubmitting} label="Enregistrer" pendingLabel="Enregistrement…" />
  );
}

function hasChanges(profile: Profile, values: ProfileValues): boolean {
  return Object.keys(changesFrom(profile, values)).length > 0;
}

// A titled part of the form.
function FormSection({
  id,
  title,
  children,
}: Readonly<{ id: string; title: string; children: ReactNode }>): JSX.Element {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

// Saves what changed; an API refusal becomes the errors of the form.
async function submitChanges(
  profile: Profile,
  onSubmit: ProfileFormProperties['onSubmit'],
  values: ProfileValues,
): Promise<FormSubmitErrors | undefined> {
  try {
    await onSubmit(changesFrom(profile, profileSchema.parse(values)));
    return;
  } catch (error: unknown) {
    return toProfileSubmitErrors(error);
  }
}

/**
« Modifier mon profil » (CU6.1, mockups J10 and J11): nickname, avatar, e-mail address (read only) and
preferences. Only what changed is saved; a refused save keeps every input. Leaving with changes asks first.
*/
export function ProfileForm({
  profile,
  onSubmit,
  onSaved,
}: Readonly<ProfileFormProperties>): JSX.Element {
  const form = useForm({
    defaultValues: initialValues(profile),
    validators: {
      onSubmit: profileSchema,
      onSubmitAsync: async ({ value }) => await submitChanges(profile, onSubmit, value),
    },
    listeners: { onChange: clearSubmitError },
  });

  return (
    <form
      noValidate
      aria-label="Modifier mon profil"
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        const formElement = event.currentTarget;
        void form.handleSubmit().then(() => {
          if (form.state.isSubmitSuccessful) {
            onSaved();
          } else {
            focusFirstError(formElement);
          }
        });
      }}
    >
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(formError) => (typeof formError === 'string' ? <FormAlert message={formError} /> : null)}
      </form.Subscribe>
      <FormSection id="profile-account" title="Compte">
        <form.Field name="avatar">{(field) => <AvatarInput field={field} />}</form.Field>
        <form.Field name="nickname">
          {(field) => <TextInput field={field} label="Pseudo" autoComplete="nickname" />}
        </form.Field>
        <EmailDisplay email={profile.email} />
      </FormSection>
      <FormSection id="profile-privacy" title="Données et confidentialité">
        <form.Field name="geolocation">
          {(field) => <CheckboxInput field={field} label={GEOLOCATION_LABEL} />}
        </form.Field>
        <form.Field name="notificationsEmail">
          {(field) => <CheckboxInput field={field} label={NOTIFICATIONS_EMAIL_LABEL} />}
        </form.Field>
      </FormSection>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => <SaveButton isSubmitting={isSubmitting} />}
      </form.Subscribe>
      <form.Subscribe selector={(state) => hasChanges(profile, state.values)}>
        {(isChanged) => <UnsavedChangesDialog shouldBlock={() => isChanged} />}
      </form.Subscribe>
    </form>
  );
}
