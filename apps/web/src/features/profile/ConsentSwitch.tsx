import { useId } from 'react';

import type { AnyFieldApi } from '@tanstack/react-form';
import type { JSX } from 'react';

/**
A consent as a switch (mockup J11): what it is for under its title, the state read by screen readers
(« activé / désactivé »). The switch is bound to a boolean field of the form.
*/
export function ConsentSwitch({
  field,
  title,
  description,
}: Readonly<{ field: AnyFieldApi; title: string; description: string }>): JSX.Element {
  const inputId = useId();
  const descriptionId = `${inputId}-description`;
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={inputId} className="block text-sm font-semibold">
          {title}
        </label>
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      <input
        id={inputId}
        name={String(field.name)}
        type="checkbox"
        role="switch"
        checked={field.state.value === true}
        aria-describedby={descriptionId}
        // Off: outlined track and dark knob; on: green track and white knob (3:1 against the card each way).
        className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-border bg-surface transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-border before:transition-transform before:content-[''] checked:border-accept checked:bg-accept checked:before:translate-x-5 checked:before:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onChange={(event) => {
          field.handleChange(event.target.checked);
        }}
        onBlur={field.handleBlur}
      />
    </div>
  );
}
