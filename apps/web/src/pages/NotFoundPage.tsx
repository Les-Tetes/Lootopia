import { Link } from '@tanstack/react-router';

import { buttonVariants } from '@/components/ui/button-variants';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';


/**
Shown for any unknown route.
*/
export function NotFoundPage(): JSX.Element {
  usePageTitle('Page introuvable');
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 px-4 focus:outline-none"
    >
      <h1 className="text-2xl font-bold">Page introuvable</h1>
      <p className="text-muted-foreground">La page demandée n'existe pas ou a été déplacée.</p>
      <Link to="/" className={buttonVariants({ variant: 'action' })}>
        Retour à l'accueil
      </Link>
    </main>
  );
}
