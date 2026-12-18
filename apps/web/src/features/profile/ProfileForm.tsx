import { useForm } from '@tanstack/react-form';
import { useEffect, useId } from 'react';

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
import { ConsentSwitch } from './ConsentSwitch';
import { PartialSaveError } from './profile-api';
import { AVATAR_RULES_MESSAGE, changesFrom, initialValues, profileSchema } from './profile-schema';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

import type { Consent, Profile, ProfileChanges, SavedPart } from './profile-api';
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
}

// What each consent is for, as the cahier § 8.7 states it (purposes and retention of the GPS coordinates).
const CONSENTS = [
  {
    name: 'geolocation',
    title: 'Position pendant les chasses',
    description:
      'Envoyée seulement quand vous validez une étape de position, pour vérifier la validation et traiter une éventuelle contestation, puis effacée 30 jours après la fin de la partie. Sans elle, ces étapes ne peuvent pas être validées.',
  },
  {
    name: 'notificationsEmail',
    title: 'E-mails de notification',
    description:
      'Facultatifs : rappels et réponses. Les e-mails qui touchent à votre compte sont toujours envoyés.',
  },
] as const;
const CONSENTS_HINT_MESSAGE =
  'Désactivés tant que vous ne les activez pas. Vous pouvez retirer chaque accord ici à tout moment.';
const EMAIL_HINT_MESSAGE = 'Cette adresse ne se modifie pas depuis cette page.';

const SAVED_PART_LABELS = new Map<SavedPart, string>([
  ['nickname', 'le pseudo'],
  ['avatar', 'l’avatar'],
  ['preferences', 'les préférences'],
]);

const FIELD_NAMES: readonly string[] = ['nickname', 'avatar', 'geolocation', 'notificationsEmail'];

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
  if (fieldMeta.geolocation?.isDirty === true) {
    changed.add('geolocation');
  }
  if (fieldMeta.notificationsEmail?.isDirty === true) {
    changed.add('notificationsEmail');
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

// A stored choice made after `applied` (a date that is absent means the user never chose).
function isNewer(stored: Consent, applied: Consent): boolean {
  return (
    stored.changedAt !== null &&
    (applied.changedAt === null || Date.parse(stored.changedAt) > Date.parse(applied.changedAt))
  );
}

// Puts one switch in step with the stored choice; returns the stored choice the switch now follows.
function keepSwitchInStep(
  form: AnyFormApi,
  field: 'geolocation' | 'notificationsEmail',
  stored: Consent,
  applied: Consent,
): Consent {
  const clearPendingAct = (): void => {
    form.setFieldMeta(field, (meta) => ({ ...meta, isDirty: false }));
  };
  if (isNewer(stored, applied)) {
    form.setFieldValue(field, stored.granted, { dontUpdateMeta: true });
    clearPendingAct();
    return stored;
  }
  if (form.getFieldMeta(field)?.isDirty === true && form.getFieldValue(field) === applied.granted) {
    clearPendingAct();
  }
  return applied;
}

// The stored choices each form's consent switches follow (the form instance lives as long as the page).
const followedConsents = new WeakMap<AnyFormApi, Profile['consents']>();

/**
Keeps the consent switches in step with the stored choices (after a save, a refetch, a change made in another
tab or device). Each switch remembers the last stored choice it applied, with its date:
- a stored choice made after it (a newer date) is shown and drops what the user did here before: a stale act
  never overwrites a later choice (RGPD art. 7: no consent recorded without an act of the user);
- an older stored choice (a GET /me answered after a save) is ignored, so the switch never shows a choice
  that is no longer stored;
- otherwise an act of the user is pending only while the switch differs from the stored choice.
*/
function useConsentsInStep(form: AnyFormApi, consents: Profile['consents']): void {
  useEffect(() => {
    const applied = followedConsents.get(form) ?? consents;
    followedConsents.set(form, {
      geolocation: keepSwitchInStep(form, 'geolocation', consents.geolocation, applied.geolocation),
      notificationsEmail: keepSwitchInStep(
        form,
        'notificationsEmail',
        consents.notificationsEmail,
        applied.notificationsEmail,
      ),
    });
  }, [form, consents]);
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
      onSubmitAsync: async ({ formApi }) => await submitChanges(profile, onSubmit, formApi),
    },
    listeners: { onChange: clearSubmitError },
  });
  useConsentsInStep(form, profile.consents);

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
        <p className="text-sm text-muted-foreground">{CONSENTS_HINT_MESSAGE}</p>
        {CONSENTS.map(({ name, title, description }) => (
          <form.Field key={name} name={name}>
            {(field) => <ConsentSwitch field={field} title={title} description={description} />}
          </form.Field>
        ))}
      </FormSection>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => <SaveButton isSubmitting={isSubmitting} />}
      </form.Subscribe>
      <form.Subscribe
        selector={(state) => hasChanges(profile, state.values, changedByUser(state.fieldMeta))}
      >
        {(isChanged) => <UnsavedChangesDialog shouldBlock={() => isChanged} />}
      </form.Subscribe>
    </form>
  );
}
