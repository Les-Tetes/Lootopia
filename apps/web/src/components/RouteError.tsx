import { Link, useRouter } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Shown when a page crashes while rendering or loading: clear message, a way to retry and a way out.
*/
export function RouteError({ reset }: Readonly<{ reset: () => void }>): JSX.Element {
  const router = useRouter();
  usePageTitle('Erreur');
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 px-4 focus:outline-none">
      <h1 className="text-2xl font-bold">Une erreur est survenue</h1>
      <p role="alert" className="text-muted-foreground">
        Cette page n'a pas pu s'afficher. Réessayez, ou revenez à l'accueil.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            // Loads the route again (only the failed chunk or data), without downloading the whole app.
            reset();
            void router.invalidate();
          }}
        >
          Réessayer
        </Button>
        <Link to="/" className={buttonVariants({ variant: 'details' })}>
          Retour à l'accueil
        </Link>
      </div>
    </main>
  );
}

/**
Shown while a page loads.
*/
export function RoutePending(): JSX.Element {
  return (
    <p role="status" className="p-6 text-muted-foreground">
      Chargement…
    </p>
  );
}
