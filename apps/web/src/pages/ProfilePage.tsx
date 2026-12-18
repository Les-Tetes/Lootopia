import { EmptyScreen } from '@/components/EmptyScreen';

import type { JSX } from 'react';

/**
Placeholder of the profile (mockup J10): its content comes with a later ticket.
*/
export function ProfilePage(): JSX.Element {
  return (
    <EmptyScreen
      title="Profil"
      message="Votre profil sera bientôt disponible. Vous pourrez y retrouver vos informations et vos récompenses."
      action={{ label: "Retour à l'accueil", to: '/home' }}
    />
  );
}
