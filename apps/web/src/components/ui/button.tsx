import { Slot } from '@radix-ui/react-slot';

import { cn } from '@/lib/class-names';

import { buttonVariants } from './button-variants';


import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, JSX } from 'react';

export type ButtonProperties = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /**
    Renders the child element (for example a link) with the button styles.
    */
    asChild?: boolean;
  };

export function Button({
  className,
  variant,
  asChild = false,
  type = 'button',
  ...properties
}: Readonly<ButtonProperties>): JSX.Element {
  const classes = cn(buttonVariants({ variant }), className);
  return asChild ? <Slot className={classes} {...properties} /> : <button type={type} className={classes} {...properties} />;
}
