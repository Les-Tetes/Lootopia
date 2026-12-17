import { useId } from 'react';

import { errorMessage } from '@/lib/form-errors';

import { Input } from './input';
import { Label } from './label';

import type { JSX } from 'react';

export interface TextFieldProperties {
  name: string;
  label: string;
  value: string;
  /**
  Field errors as TanStack Form gives them (Zod issues or API messages); the first one is shown.
  */
  errors: readonly unknown[];
  onChange: (value: string) => void;
  onBlur: () => void;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  /**
  Id of an element that describes the field (for example the password criteria), read after the error.
  */
  describedBy?: string;
}

/**
Label, input and error message, linked together for screen readers.
*/
export function TextField({
  name,
  label,
  value,
  errors,
  onChange,
  onBlur,
  type = 'text',
  autoComplete,
  describedBy,
}: Readonly<TextFieldProperties>): JSX.Element {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const error = errors.map((item) => errorMessage(item)).find((message) => message !== undefined);
  const descriptionIds = [error === undefined ? undefined : errorId, describedBy]
    .filter((id) => id !== undefined)
    .join(' ');

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        name={name}
        type={type}
        value={value}
        autoComplete={autoComplete}
        aria-invalid={error !== undefined}
        aria-describedby={descriptionIds === '' ? undefined : descriptionIds}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onBlur={onBlur}
      />
      {error === undefined ? null : (
        <p id={errorId} role="alert" className="text-sm text-refuse">
          {error}
        </p>
      )}
    </div>
  );
}
