import { Link, Outlet } from '@tanstack/react-router';

import { navLinkClass } from '@/components/nav-link-class';

import type { JSX } from 'react';

/**
Player template, mobile first: content on top, navigation bar at the bottom of the screen.
*/
export function PlayerLayout(): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] focus:outline-none"
      >
        <Outlet />
      </main>
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 border-t border-muted bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto flex max-w-xl justify-around gap-2 p-2">
          <li>
            <Link to="/" className={navLinkClass}>
              Accueil
            </Link>
          </li>
          {import.meta.env.DEV ? (
            <li>
              <Link to="/design-system" className={navLinkClass}>
                Design system
              </Link>
            </li>
          ) : null}
        </ul>
      </nav>
    </div>
  );
}
