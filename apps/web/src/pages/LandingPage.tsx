import { Link } from '@tanstack/react-router';

import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/class-names';
import { usePageTitle } from '@/lib/page-title';

import type { JSX, ReactNode } from 'react';

const ICON_PROPS = {
  'aria-hidden': true,
  className: 'flex-none text-accent',
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const FEATURES: readonly { label: string; icon: ReactNode }[] = [
  {
    label: 'Explorez votre ville étape par étape',
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12z" />
        <circle cx="12" cy="9" r="2.5" />
      </svg>
    ),
  },
  {
    label: 'Gagnez badges et couronnes',
    icon: (
      <svg {...ICON_PROPS}>
        <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
      </svg>
    ),
  },
  {
    label: 'Créez vos propres parcours',
    icon: (
      <svg {...ICON_PROPS}>
        <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
      </svg>
    ),
  },
];

// The focus ring of the buttons (Bleu anthracite) would not show on the dark page.
const FOCUS_ON_DARK =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nav-foreground';

/**
Landing page of a visitor (mockup J01): presentation of Lootopia, then the sign-up and login forms (J02).
*/
export function LandingPage(): JSX.Element {
  usePageTitle();
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="relative flex min-h-dvh flex-col items-center overflow-hidden bg-nav px-7 pt-24 pb-10 text-nav-foreground focus:outline-none"
    >
      <div
        aria-hidden="true"
        className="absolute top-[120px] left-1/2 -ml-[260px] size-[520px] rounded-full border border-nav-hover"
      />
      <div
        aria-hidden="true"
        className="absolute top-[190px] left-1/2 -ml-[190px] size-[380px] rounded-full border border-dashed border-slate-700"
      />
      <div className="relative flex w-full max-w-sm flex-1 flex-col items-center">
        <div
          aria-hidden="true"
          className="mt-16 flex size-28 items-center justify-center rounded-[28px] border-3 border-accent bg-nav-hover"
        >
          <span className="font-heading text-[64px] leading-none font-bold">L</span>
        </div>
        <h1 className="mt-9 text-[40px] font-bold tracking-wide">Lootopia</h1>
        <p className="mt-2 text-center text-[15px] text-muted">Chasses au trésor connectées</p>
        <ul className="mt-14 flex w-full flex-col gap-3.5">
          {FEATURES.map(({ label, icon }) => (
            <li key={label} className="flex items-center gap-3 text-sm">
              {icon}
              {label}
            </li>
          ))}
        </ul>
        <div className="min-h-10 flex-1" />
        <Link
          to="/register"
          className={cn(
            buttonVariants({ variant: 'action' }),
            'h-13 w-full text-base font-bold',
            FOCUS_ON_DARK,
          )}
        >
          Commencer l'aventure
        </Link>
        <Link
          to="/login"
          className={cn(
            'mt-4 flex min-h-11 items-center rounded-md text-sm font-semibold text-primary underline hover:text-cyan-300',
            FOCUS_ON_DARK,
          )}
        >
          J'ai déjà un compte
        </Link>
      </div>
    </main>
  );
}
