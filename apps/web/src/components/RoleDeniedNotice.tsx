import { useSearch } from '@tanstack/react-router';

import { parseDeniedSpace } from '@/lib/roles';

import type { DeniedSpace } from '@/lib/roles';
import type { JSX } from 'react';

function messageFor(space: DeniedSpace): string {
  const audience = space === 'admin' ? 'administrateurs' : 'organisateurs';
  return `Cet espace est réservé aux ${audience} : vous êtes revenu sur votre accueil.`;
}

/**
Explains why a user who opened a space of another role (`?denied=admin|organizer`, set by `requireRole`) is on their home.
The `role="status"` region is announced politely; nothing of the forbidden space is rendered.
*/
export function RoleDeniedNotice(): JSX.Element | null {
  const denied = parseDeniedSpace(useSearch({ strict: false }).denied);
  if (denied === undefined) {
    return null;
  }
  return (
    <p
      role="status"
      className="mb-4 rounded-md border border-muted bg-surface p-3 text-sm text-foreground"
    >
      {messageFor(denied)}
    </p>
  );
}
