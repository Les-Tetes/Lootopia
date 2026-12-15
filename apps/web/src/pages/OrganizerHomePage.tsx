import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Placeholder of the organizer space: its screens come with the organizer tickets.
*/
export function OrganizerHomePage(): JSX.Element {
  usePageTitle('Espace organisateur');
  return <h1 className="text-2xl font-bold">Espace organisateur</h1>;
}
