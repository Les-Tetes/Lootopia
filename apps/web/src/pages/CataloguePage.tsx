import { EmptyScreen } from '@/components/EmptyScreen';

import type { JSX } from 'react';

/**
Placeholder of the hunt catalogue: its content comes with ticket P001-040.
*/
export function CataloguePage(): JSX.Element {
  return (
    <EmptyScreen
      title="Catalogue des chasses"
      message="Le catalogue sera bientôt disponible : les chasses publiées apparaîtront ici."
      action={{ label: "Retour à l'accueil", to: '/' }}
    />
  );
}
