import { Link } from '@tanstack/react-router';

import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/class-names';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Explicit empty screen of a page whose content comes with a later ticket: a title, a short message and a way out
(`action`), never an error.
*/
export function EmptyScreen({
  title,
  message,
  action,
}: Readonly<{
  title: string;
  message: string;
  action: { label: string; to: string };
}>): JSX.Element {
  usePageTitle(title);
  return (
    <>
      <h1 className="text-2xl font-bold break-words">{title}</h1>
      <p className="mt-2 text-muted-foreground">{message}</p>
      <Link to={action.to} className={cn(buttonVariants({ variant: 'action' }), 'mt-4')}>
        {action.label}
      </Link>
    </>
  );
}
