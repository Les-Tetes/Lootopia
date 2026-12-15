import { cva } from 'class-variance-authority';

// Buttons of the « Design system » page: action, « Voir les détails », « Accepter / Oui », « Refuser / Non ».
export const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        action: 'bg-primary text-primary-foreground hover:bg-primary/90',
        details: 'border border-primary bg-background text-primary hover:bg-muted',
        accept: 'bg-accept text-accept-foreground hover:bg-accept/90',
        refuse: 'bg-refuse text-refuse-foreground hover:bg-refuse/90',
      },
    },
    defaultVariants: { variant: 'action' },
  },
);
