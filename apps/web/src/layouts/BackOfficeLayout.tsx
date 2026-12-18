import { Link, Outlet, useRouterState } from '@tanstack/react-router';

import { navLinkOnDarkClass } from '@/components/nav-link-class';
import { getSessionUser } from '@/features/auth/auth-session';
import { hasRole, Role } from '@/lib/roles';

import type { JSX } from 'react';

/**
Organizer and administrator template, for computers: side navigation, on top on narrow screens.
The menu only shows the spaces the account's role opens (mockups O1, A1), plus the player space that every account has.
*/
export function BackOfficeLayout(): JSX.Element {
  // Re-read on each navigation, like useIsVisitor: the session lives in module memory.
  useRouterState({ select: (state) => state.location.href });
  const role = getSessionUser()?.role ?? Role.Player;
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <nav aria-label="Navigation principale" className="bg-nav p-4 text-nav-foreground md:w-64">
        <p className="mb-4 font-heading text-lg font-bold">Lootopia</p>
        <ul className="flex flex-wrap gap-2 md:flex-col">
          {hasRole(role, Role.Organizer) ? (
            <li>
              <Link to="/organizer" className={navLinkOnDarkClass}>
                Organisateur
              </Link>
            </li>
          ) : null}
          {hasRole(role, Role.Administrator) ? (
            <li>
              <Link to="/admin" className={navLinkOnDarkClass}>
                Administration
              </Link>
            </li>
          ) : null}
          <li>
            <Link to="/home" className={navLinkOnDarkClass}>
              Espace joueur
            </Link>
          </li>
        </ul>
      </nav>
      <main id="main-content" tabIndex={-1} className="flex-1 p-6 focus:outline-none">
        <Outlet />
      </main>
    </div>
  );
}
