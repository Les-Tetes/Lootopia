import { cn } from '@/lib/class-names';

import type { ComponentProps, JSX } from 'react';


export function Input({ className, ...properties }: ComponentProps<'input'>): JSX.Element {
  return (
    <input
      className={cn(
        'min-h-11 w-full rounded-md border border-border bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-refuse',
        className,
      )}
      {...properties}
    />
  );
}
