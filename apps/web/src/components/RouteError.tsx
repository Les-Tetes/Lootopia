import { Link, useRouter } from '@tanstack/react-router';

import { MAIN_CONTENT_ID } from '@/components/RootLayout';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

interface RouteErrorProperties {
  reset: () => void;
}

/**
Shown when a page crashes while rendering or loading: clear message, a way to retry and a way out.
It renders inside the layout's `<main>`, so it has no landmark of its own.
*/
export function RouteError({ reset }: Readonly<RouteErrorProperties>): JSX.Element {
  const router = useRouter();
  usePageTitle('Erreur');
  return (
    <section className="flex flex-col items-start gap-4">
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
    </section>
  );
}

/**
Same message for a crash of the root or of a layout: nothing around it, so it brings its own `<main>`.
*/
export function PageRouteError({ reset }: Readonly<RouteErrorProperties>): JSX.Element {
  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 focus:outline-none"
    >
      <RouteError reset={reset} />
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

/**
Shown while the session is restored at the first load (before any layout exists): a landmark and a status, so
the wait is announced and the page does not stay blank. It only appears after the router's 200 ms delay.
*/
export function RootPending(): JSX.Element {
  return (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      aria-busy="true"
      className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 focus:outline-none"
    >
      <p role="status" className="text-center text-muted-foreground">
        Chargement…
      </p>
    </main>
  );
}
