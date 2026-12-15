import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

export function HomePage(): JSX.Element {
  usePageTitle();
  return (
    <>
      <h1 className="text-2xl font-bold">Lootopia</h1>
      <p className="mt-2 text-muted-foreground">Plateforme de chasses au trésor géolocalisées.</p>
    </>
  );
}
