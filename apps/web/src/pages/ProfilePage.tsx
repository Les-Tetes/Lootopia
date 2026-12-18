import { EmptyScreen } from '@/components/EmptyScreen';

import type { JSX } from 'react';

/**
Placeholder of the profile (mockup J10): its content comes with a later ticket.
*/
export function ProfilePage(): JSX.Element {
  return (
    <EmptyScreen
      title="Profil"
      message="Cet écran n'est pas encore disponible : votre profil apparaîtra ici."
    />
  );
}
