import { Link } from '@tanstack/react-router';

import { RoleDeniedNotice } from '@/components/RoleDeniedNotice';
import { buttonVariants } from '@/components/ui/button-variants';
import { getSessionUser } from '@/features/auth/auth-session';
import { cn } from '@/lib/class-names';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

const CARD = 'rounded-xl bg-surface p-4 text-sm shadow-[0_2px_8px_rgba(15,23,42,0.08)]';

/**
Home of a signed-in player (mockup J03). The game in progress and the next hunts come with the catalogue
and « Mes chasses » tickets: until then, each section says it is empty and leads to the catalogue.
*/
export function PlayerHomePage(): JSX.Element {
  usePageTitle('Accueil');
  const user = getSessionUser();
  return (
    <div className="flex flex-col gap-4">
      <RoleDeniedNotice />
      <div>
        <h1 className="text-2xl leading-tight font-bold break-words">
          {user === null ? 'Bonjour' : `Bonjour ${user.nickname}`}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Prêt pour une nouvelle quête ?</p>
      </div>
      <section aria-labelledby="current-hunt-title">
        <h2 id="current-hunt-title" className="mb-2.5 text-[17px] font-bold">
          Jeu en cours
        </h2>
        <div className={CARD}>
          <p>Aucune chasse en cours.</p>
          <Link
            to="/hunts"
            className={cn(
              buttonVariants({ variant: 'action' }),
              'mt-3 w-full text-[15px] font-bold',
            )}
          >
            Découvrir les chasses
          </Link>
        </div>
      </section>
      <section aria-labelledby="next-hunts-title">
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <h2 id="next-hunts-title" className="text-[17px] font-bold">
            Prochaines chasses
          </h2>
          <Link
            to="/hunts"
            className="inline-flex min-h-6 items-center rounded-md text-[13px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Tout voir<span className="sr-only"> les chasses</span>
          </Link>
        </div>
        <p className={CARD}>Aucune chasse à venir pour l'instant.</p>
      </section>
    </div>
  );
}
