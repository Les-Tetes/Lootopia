import { useId } from 'react';

import { errorMessage } from '@/lib/form-errors';

import type { JSX, ReactNode } from 'react';

export interface CheckboxFieldProperties {
  name: string;
  label: ReactNode;
  isChecked: boolean;
  errors: readonly unknown[];
  onChange: (isChecked: boolean) => void;
  onBlur: () => void;
}

/**
Checkbox with its label and error message, linked together for screen readers.
*/
export function CheckboxField({
  name,
  label,
  isChecked,
  errors,
  onChange,
  onBlur,
}: Readonly<CheckboxFieldProperties>): JSX.Element {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const error = errors.map((item) => errorMessage(item)).find((message) => message !== undefined);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-11 items-center gap-3">
        <input
          id={inputId}
          name={name}
          type="checkbox"
          checked={isChecked}
          className="size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
          onBlur={onBlur}
        />
        <label htmlFor={inputId} className="text-sm text-foreground">
          {label}
        </label>
      </div>
      {error === undefined ? null : (
        <p id={errorId} role="alert" className="text-sm text-refuse">
          {error}
        </p>
      )}
    </div>
  );
}
