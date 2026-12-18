import type { JSX } from 'react';

/**
Error of the whole form, announced by screen readers as soon as it appears.
*/
export function FormAlert({ message }: Readonly<{ message: string }>): JSX.Element {
  return (
    <p
      role="alert"
      tabIndex={-1}
      className="rounded-md border border-refuse p-3 text-sm text-refuse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {message}
    </p>
  );
}
