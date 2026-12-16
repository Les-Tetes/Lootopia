import { useForm } from '@tanstack/react-form';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { TextField } from '@/components/ui/text-field';
import { toFormSubmitErrors } from '@/lib/form-errors';

import { referenceFormSchema } from './reference-form-schema';

import type { ReferenceFormValues } from './reference-form-schema';
import type { FormSubmitErrors } from '@/lib/form-errors';
import type { AnyFieldApi } from '@tanstack/react-form';
import type { JSX } from 'react';

export interface ReferenceFormProperties {
  /**
  Sends the values to the API; throws an `ApiError` when the API refuses them.
  */
  onSubmit: (values: ReferenceFormValues) => Promise<void>;
  /**
  Called when the user edits a field, so the screen can drop a previous success message.
  */
  onEdit?: () => void;
}

const FIELD_NAMES: readonly string[] = ['email', 'nickname'];

/*
Zod checks the input first (`onSubmit` validator); only valid values reach the API (`onSubmitAsync`),
whose Problem Details errors come back as field and form errors.
*/
async function submitToApi(
  onSubmit: ReferenceFormProperties['onSubmit'],
  values: ReferenceFormValues,
): Promise<FormSubmitErrors | undefined> {
  try {
    await onSubmit(referenceFormSchema.parse(values));
    return undefined;
  } catch (error: unknown) {
    return toFormSubmitErrors(error, FIELD_NAMES);
  }
}

/*
A submit error (Zod or API) no longer applies once the user changes the field.
*/
function clearSubmitError({ fieldApi }: { fieldApi: AnyFieldApi }): void {
  fieldApi.setMeta((meta) => ({ ...meta, errorMap: { ...meta.errorMap, onSubmit: undefined } }));
}

function onFieldChange(onEdit?: () => void): (event: { fieldApi: AnyFieldApi }) => void {
  return (event) => {
    clearSubmitError(event);
    onEdit?.();
  };
}

function SubmitButton({ isSubmitting }: Readonly<{ isSubmitting: boolean }>): JSX.Element {
  return (
    <Button type="submit" disabled={isSubmitting}>
      {isSubmitting ? 'Envoi…' : 'Enregistrer'}
    </Button>
  );
}

/**
Reference assembly of TanStack Form, Zod and the shadcn/ui fields: input errors under each field,
API errors (Problem Details `errors` and `detail`) under the fields and above the form.
*/
export function ReferenceForm({
  onSubmit,
  onEdit,
}: Readonly<ReferenceFormProperties>): JSX.Element {
  const form = useForm({
    defaultValues: { email: '', nickname: '' } satisfies ReferenceFormValues,
    validators: {
      onSubmit: referenceFormSchema,
      onSubmitAsync: async ({ value }) => await submitToApi(onSubmit, value),
    },
    listeners: { onChange: onFieldChange(onEdit) },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(formError) => (typeof formError === 'string' ? <FormAlert message={formError} /> : null)}
      </form.Subscribe>
      <form.Field name="email">
        {(field) => (
          <TextField
            name={field.name}
            label="Adresse e-mail"
            type="email"
            autoComplete="email"
            value={field.state.value}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>
      <form.Field name="nickname">
        {(field) => (
          <TextField
            name={field.name}
            label="Pseudo"
            autoComplete="nickname"
            value={field.state.value}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => <SubmitButton isSubmitting={isSubmitting} />}
      </form.Subscribe>
    </form>
  );
}
