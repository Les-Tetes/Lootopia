import { Link } from '@tanstack/react-router';

import { buttonVariants } from '@/components/ui/button-variants';

import type { JSX } from 'react';


/**
Shown for any unknown route.
*/
export function NotFoundPage(): JSX.Element {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 px-4">
      <h1 className="text-2xl font-bold">Page introuvable</h1>
      <p className="text-muted-foreground">La page demandée n'existe pas ou a été déplacée.</p>
      <Link to="/" className={buttonVariants({ variant: 'action' })}>
        Retour à l'accueil
      </Link>
    </main>
  );
}
