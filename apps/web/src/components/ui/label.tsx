import { Root } from '@radix-ui/react-label';

import { cn } from '@/lib/class-names';

import type { ComponentProps, JSX } from 'react';


export function Label({ className, ...properties }: ComponentProps<typeof Root>): JSX.Element {
  return <Root className={cn('text-sm font-medium text-foreground', className)} {...properties} />;
}
