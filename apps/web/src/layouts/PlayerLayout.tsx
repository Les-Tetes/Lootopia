import { Link, Outlet } from '@tanstack/react-router';

import { navLinkClass } from '@/components/nav-link-class';

import type { JSX } from 'react';


/**
Player template, mobile first: content on top, navigation bar at the bottom of the screen.
*/
export function PlayerLayout(): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-6 pb-24">
        <Outlet />
      </main>
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 border-t border-border bg-background">
        <ul className="mx-auto flex max-w-xl justify-around gap-2 p-2">
          <li>
            <Link to="/" className={navLinkClass}>
              Accueil
            </Link>
          </li>
          <li>
            <Link to="/design-system" className={navLinkClass}>
              Design system
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
