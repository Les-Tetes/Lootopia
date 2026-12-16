import type { JSX } from 'react';

/**
Error of the whole form, announced by screen readers as soon as it appears.
*/
export function FormAlert({ message }: Readonly<{ message: string }>): JSX.Element {
  return (
    <p role="alert" className="rounded-md border border-refuse p-3 text-sm text-refuse">
      {message}
    </p>
  );
}
