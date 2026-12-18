import { Link } from '@tanstack/react-router';

import type { JSX } from 'react';

/**
Dark header of the player screens (mockups J02, J03), aligned with the content column: the « Lootopia » brand leads back
to the home (the landing page for a visitor, the role's home for a signed-in user).
`showLogin`: adds a « Se connecter » link, for a visitor on a page that is open to everyone (the catalogue).
*/
export function AppHeader({ showLogin = false }: Readonly<{ showLogin?: boolean }>): JSX.Element {
  const linkClass =
    'rounded-md text-nav-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nav-foreground';
  return (
    <header className="flex h-16 flex-none items-center bg-nav">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4">
        <Link to="/" className={`${linkClass} font-heading text-[22px] font-bold`}>
          Lootopia
        </Link>
        {showLogin ? (
          <Link to="/login" className={`${linkClass} min-h-6 text-sm font-semibold underline`}>
            Se connecter
          </Link>
        ) : null}
      </div>
    </header>
  );
}
