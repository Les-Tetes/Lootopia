import { EmptyScreen } from '@/components/EmptyScreen';

import type { JSX } from 'react';

/**
Placeholder of « Mes chasses » (mockup J06): its content comes with a later ticket.
*/
export function MyHuntsPage(): JSX.Element {
  return (
    <EmptyScreen
      title="Mes chasses"
      message="Vous ne participez à aucune chasse pour le moment. Les chasses que vous rejoindrez apparaîtront ici."
      action={{ label: 'Découvrir les chasses', to: '/hunts' }}
    />
  );
}
