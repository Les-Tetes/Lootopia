import { EmptyScreen } from '@/components/EmptyScreen';

import type { JSX } from 'react';

/**
Placeholder of « Mes chasses » (mockup J06): its content comes with a later ticket.
*/
export function MyHuntsPage(): JSX.Element {
  return (
    <EmptyScreen
      title="Mes chasses"
      message="Cet écran n'est pas encore disponible : les chasses auxquelles vous participez apparaîtront ici."
    />
  );
}
