import { useForm } from '@tanstack/react-form';
import { useId, useState } from 'react';

import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NICKNAME_TAKEN_MESSAGE } from '@/features/auth/auth-errors';
import { clearSubmitError } from '@/features/auth/clear-submit-error';
import { focusFirstError } from '@/features/auth/focus-first-error';
import { SubmitButton, TextInput } from '@/features/auth/form-fields';
import { ApiError } from '@/lib/api-error';
import { toFormSubmitErrors } from '@/lib/form-errors';

import { AvatarInput } from './AvatarInput';
import { ConsentSettings } from './ConsentSettings';
import { PartialSaveError } from './profile-api';
import { AVATAR_RULES_MESSAGE, changesFrom, initialValues, profileSchema } from './profile-schema';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

import type { ConsentName, Profile, ProfileChanges, SavedPart } from './profile-api';
import type { ProfileField, ProfileValues } from './profile-schema';
import type { FormSubmitErrors } from '@/lib/form-errors';
import type { AnyFormApi } from '@tanstack/react-form';
import type { JSX, ReactNode, SyntheticEvent } from 'react';

export interface ProfileFormProperties {
  profile: Profile;
  /**
  Saves the changes; throws an `ApiError` when the API refuses them.
  */
  onSubmit: (changes: ProfileChanges) => Promise<void>;
  /**
  Called once the changes are saved (`wasChanged`: false when there was nothing to save); it leaves the
  form with `ignoreBlocker` (nothing left to lose).
  */
  onSaved: (wasChanged: boolean) => void;
  /**
  Saves one consent at once (not part of the form): throws an `ApiError` when the API refuses it.
  */
  onConsentChange: (name: ConsentName, isGranted: boolean) => Promise<void>;
}

const EMAIL_HINT_MESSAGE = 'Cette adresse ne se modifie pas depuis cette page.';

const SAVED_PART_LABELS = new Map<SavedPart, string>([
  ['nickname', 'le pseudo'],
  ['avatar', 'l’avatar'],
]);

const FIELD_NAMES: readonly string[] = ['nickname', 'avatar'];

function toFieldErrors(error: unknown): FormSubmitErrors {
  if (error instanceof ApiError && error.code === 'NICKNAME_TAKEN') {
    return { fields: { nickname: NICKNAME_TAKEN_MESSAGE } };
  }
  if (error instanceof ApiError && error.code === 'INVALID_IMAGE') {
    return { fields: { avatar: AVATAR_RULES_MESSAGE } };
  }
  return toFormSubmitErrors(error, FIELD_NAMES);
}

// A request failed after others were saved: say what is stored, the rest of the form keeps its input.
function toProfileSubmitErrors(error: unknown): FormSubmitErrors {
  if (!(error instanceof PartialSaveError)) {
    return toFieldErrors(error);
  }
  const errors = toFieldErrors(error.reason);
  const saved = error.saved.map((part) => SAVED_PART_LABELS.get(part) ?? part).join(', ');
  const notice = `Déjà enregistré : ${saved}. Corrigez l’erreur indiquée, puis enregistrez de nouveau.`;
  return { ...errors, form: [notice, errors.form].filter(Boolean).join(' ') };
}

// The e-mail address is shown here, not changed (its change, with a confirmation link, is P001-018).
function EmailDisplay({ email }: Readonly<{ email: string }>): JSX.Element {
  const inputId = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={inputId}>Adresse e-mail</Label>
      <Input
        id={inputId}
        type="email"
        value={email}
        readOnly
        aria-describedby={`${inputId}-hint`}
        className="bg-muted"
      />
      <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
        {EMAIL_HINT_MESSAGE}
      </p>
    </div>
  );
}

function SaveButton({ isSubmitting }: Readonly<{ isSubmitting: boolean }>): JSX.Element {
  return (
    <SubmitButton isSubmitting={isSubmitting} label="Enregistrer" pendingLabel="Enregistrement…" />
  );
}

type FieldMetas = Partial<Record<ProfileField, { isDirty: boolean } | undefined>>;

// The fields the user changed in this form: a value the saved profile changed meanwhile is not one of them.
function changedByUser(fieldMeta: FieldMetas): (field: ProfileField) => boolean {
  const changed = new Set<ProfileField>();
  if (fieldMeta.nickname?.isDirty === true) {
    changed.add('nickname');
  }
  return (field) => changed.has(field);
}

function hasChanges(
  profile: Profile,
  values: ProfileValues,
  isChangedByUser: (field: ProfileField) => boolean,
): boolean {
  return Object.keys(changesFrom(profile, values, isChangedByUser)).length > 0;
}

// A titled part of the form.
function FormSection({
  id,
  title,
  children,
}: Readonly<{ id: string; title: string; children: ReactNode }>): JSX.Element {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl bg-surface p-4">
      <h2
        id={id}
        className="font-sans text-xs font-bold tracking-widest text-muted-foreground uppercase"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

// Submits the form: on success it leaves through `onSaved`, otherwise the focus goes to the first error.
function submitForm(
  event: SyntheticEvent<HTMLFormElement>,
  form: AnyFormApi,
  profile: Profile,
  onSaved: (wasChanged: boolean) => void,
): void {
  event.preventDefault();
  const formElement = event.currentTarget;
  const values = profileSchema.safeParse(form.state.values);
  const wasChanged =
    values.success && hasChanges(profile, values.data, changedByUser(form.state.fieldMeta));
  void form.handleSubmit().then(() => {
    if (form.state.isSubmitSuccessful) {
      onSaved(wasChanged);
    } else {
      focusFirstError(formElement);
    }
  });
}

// Saves what changed; an API refusal becomes the errors of the form.
async function submitChanges(
  profile: Profile,
  onSubmit: ProfileFormProperties['onSubmit'],
  form: AnyFormApi,
): Promise<FormSubmitErrors | undefined> {
  try {
    const values = profileSchema.parse(form.state.values);
    await onSubmit(changesFrom(profile, values, changedByUser(form.state.fieldMeta)));
    return;
  } catch (error: unknown) {
    return toProfileSubmitErrors(error);
  }
}

/**
« Modifier mon profil » (CU6.1, mockups J10 and J11): nickname, avatar, e-mail address (read only) and
consents. Only what changed is saved; a refused save keeps every input. Leaving with changes asks first. The
consents are saved one by one as soon as they change (`ConsentSettings`), never by « Enregistrer ».
*/
export function ProfileForm({
  profile,
  onSubmit,
  onSaved,
  onConsentChange,
}: Readonly<ProfileFormProperties>): JSX.Element {
  const form = useForm({
    defaultValues: initialValues(profile),
    validators: {
      onSubmit: profileSchema,
      onSubmitAsync: async ({ formApi }) => await submitChanges(profile, onSubmit, formApi),
    },
    listeners: { onChange: clearSubmitError },
  });
  // A consent being saved: leaving would hide its outcome (a failed withdrawal above all), so it blocks like
  // unsaved input, and « Enregistrer » waits for it.
  const [isConsentSaving, setIsConsentSaving] = useState(false);
  const changeConsent = async (name: ConsentName, isGranted: boolean): Promise<void> => {
    setIsConsentSaving(true);
    try {
      await onConsentChange(name, isGranted);
    } finally {
      setIsConsentSaving(false);
    }
  };

  return (
    <form
      noValidate
      aria-label="Modifier mon profil"
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        submitForm(event, form, profile, onSaved);
      }}
    >
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(formError) => (typeof formError === 'string' ? <FormAlert message={formError} /> : null)}
      </form.Subscribe>
      <FormSection id="profile-account" title="Compte">
        <form.Field name="avatar">
          {(field) => <AvatarInput field={field} profile={profile} />}
        </form.Field>
        <form.Field name="nickname">
          {(field) => <TextInput field={field} label="Pseudo" autoComplete="nickname" />}
        </form.Field>
        <EmailDisplay email={profile.email} />
      </FormSection>
      <FormSection id="profile-privacy" title="Données et confidentialité">
        <ConsentSettings consents={profile.consents} onChange={changeConsent} />
      </FormSection>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => <SaveButton isSubmitting={isSubmitting || isConsentSaving} />}
      </form.Subscribe>
      <form.Subscribe
        selector={(state) => hasChanges(profile, state.values, changedByUser(state.fieldMeta))}
      >
        {(isChanged) => <UnsavedChangesDialog shouldBlock={() => isChanged || isConsentSaving} />}
      </form.Subscribe>
    </form>
  );
}
