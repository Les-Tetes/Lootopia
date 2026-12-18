import { RoleDeniedNotice } from '@/components/RoleDeniedNotice';
import { usePageTitle } from '@/lib/page-title';

import type { JSX } from 'react';

/**
Placeholder of the administration space: its screens come with the administration tickets.
*/
export function AdminHomePage(): JSX.Element {
  usePageTitle('Administration');
  return (
    <>
      <RoleDeniedNotice />
      <h1 className="text-2xl font-bold">Administration</h1>
      <p className="mt-2 text-muted-foreground">Cet espace sera bientôt disponible.</p>
    </>
  );
}
