import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Placeholder of the hunt catalogue: its content comes with ticket P001-040.
*/
export function CataloguePage(): JSX.Element {
  usePageTitle('Catalogue des chasses');
  return (
    <>
      <h1 className="text-2xl font-bold">Catalogue des chasses</h1>
      <p className="mt-2 text-muted-foreground">Les chasses publiées apparaîtront ici.</p>
    </>
  );
}
