import { Link } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { TextField } from '@/components/ui/text-field';

import type { TextFieldProperties } from '@/components/ui/text-field';
import type { AnyFieldApi } from '@tanstack/react-form';
import type { JSX } from 'react';

type TextInputProperties = Pick<
  TextFieldProperties,
  'label' | 'type' | 'autoComplete' | 'describedBy'
> & { field: AnyFieldApi };

/**
A TextField bound to a TanStack Form field.
*/
export function TextInput({ field, ...properties }: Readonly<TextInputProperties>): JSX.Element {
  return (
    <TextField
      {...properties}
      name={String(field.name)}
      value={String(field.state.value)}
      errors={field.state.meta.errors}
      onChange={field.handleChange}
      onBlur={field.handleBlur}
    />
  );
}

/**
A CheckboxField bound to a TanStack Form field.
*/
export function CheckboxInput({
  field,
  label,
}: Readonly<{ field: AnyFieldApi; label: string }>): JSX.Element {
  return (
    <CheckboxField
      name={String(field.name)}
      label={label}
      isChecked={field.state.value === true}
      errors={field.state.meta.errors}
      onChange={field.handleChange}
      onBlur={field.handleBlur}
    />
  );
}

export function SubmitButton({
  isSubmitting,
  label,
  pendingLabel,
}: Readonly<{ isSubmitting: boolean; label: string; pendingLabel: string }>): JSX.Element {
  return (
    <>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? pendingLabel : label}
      </Button>
      <span role="status" className="sr-only">
        {isSubmitting ? pendingLabel : ''}
      </span>
    </>
  );
}

/**
Link from one form of the « Inscription / connexion » screen to the other.
*/
export function SwitchFormLink({
  question,
  to,
  label,
}: Readonly<{ question: string; to: '/login' | '/register'; label: string }>): JSX.Element {
  return (
    <p className="text-sm">
      {question}{' '}
      <Link to={to} className="font-semibold text-primary underline">
        {label}
      </Link>
    </p>
  );
}
