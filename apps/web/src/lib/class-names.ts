import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import type { ClassValue } from 'clsx';

/**
Merges Tailwind classes, the later ones winning (shadcn/ui helper).
*/
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
