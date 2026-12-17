import { Link } from '@tanstack/react-router';

import { buttonVariants } from '@/components/ui/button-variants';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

export function HomePage(): JSX.Element {
  usePageTitle();
  return (
    <>
      <h1 className="text-2xl font-bold">Lootopia</h1>
      <p className="mt-2 text-muted-foreground">Plateforme de chasses au trésor géolocalisées.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/register" className={buttonVariants({ variant: 'action' })}>
          Créer un compte
        </Link>
        <Link to="/login" className={buttonVariants({ variant: 'details' })}>
          Se connecter
        </Link>
      </div>
    </>
  );
}
