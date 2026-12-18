import { Link } from '@tanstack/react-router';

import type { JSX } from 'react';

/**
Dark header of the player screens (mockups J02, J03): the « Lootopia » brand leads back to the home
(the landing page for a visitor, the role's home for a signed-in user).
*/
export function AppHeader(): JSX.Element {
  return (
    <header className="flex h-16 flex-none items-center bg-nav px-4">
      <Link
        to="/"
        className="rounded-md font-heading text-[22px] font-bold text-nav-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nav-foreground"
      >
        Lootopia
      </Link>
    </header>
  );
}
