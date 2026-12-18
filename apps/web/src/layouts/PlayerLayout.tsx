import { Link, Outlet } from '@tanstack/react-router';

import { AppHeader } from '@/components/AppHeader';
import { bottomNavLinkClass } from '@/components/nav-link-class';
import { PlayerNavigation } from '@/components/PlayerNavigation';

import type { JSX } from 'react';

/**
Player template, mobile first (mockup J03): header on top, content, navigation bar at the bottom of the screen.
*/
export function PlayerLayout(): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-xl flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] focus:outline-none"
      >
        <Outlet />
      </main>
      <PlayerNavigation>
        {import.meta.env.DEV ? (
          <li>
            <Link to="/design-system" className={bottomNavLinkClass}>
              Design system
            </Link>
          </li>
        ) : null}
      </PlayerNavigation>
    </div>
  );
}
