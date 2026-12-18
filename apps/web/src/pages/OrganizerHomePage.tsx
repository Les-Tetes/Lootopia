import { RoleDeniedNotice } from '@/components/RoleDeniedNotice';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Placeholder of the organizer space: its screens come with the organizer tickets.
*/
export function OrganizerHomePage(): JSX.Element {
  usePageTitle('Espace organisateur');
  return (
    <>
      <RoleDeniedNotice />
      <h1 className="text-2xl font-bold">Espace organisateur</h1>
      <p className="mt-2 text-muted-foreground">Cet espace sera bientôt disponible.</p>
    </>
  );
}
