import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Explicit empty screen of a page whose content comes with a later ticket: a title and a short message, never an error.
*/
export function EmptyScreen({
  title,
  message,
}: Readonly<{ title: string; message: string }>): JSX.Element {
  usePageTitle(title);
  return (
    <>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{message}</p>
    </>
  );
}
