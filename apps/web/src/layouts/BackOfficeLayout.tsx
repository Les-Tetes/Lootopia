import { Link, Outlet } from '@tanstack/react-router';

import { navLinkClass } from '@/components/nav-link-class';

import type { JSX } from 'react';


/**
Organizer and administrator template, for computers: side navigation, on top on narrow screens.
*/
export function BackOfficeLayout(): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <nav aria-label="Navigation principale" className="border-b border-border bg-muted p-4 md:w-64 md:border-r md:border-b-0">
        <p className="mb-4 font-heading text-lg font-bold">Lootopia</p>
        <ul className="flex flex-wrap gap-2 md:flex-col">
          <li>
            <Link to="/organizer" className={navLinkClass}>
              Organisateur
            </Link>
          </li>
          <li>
            <Link to="/admin" className={navLinkClass}>
              Administration
            </Link>
          </li>
          <li>
            <Link to="/" className={navLinkClass}>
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
