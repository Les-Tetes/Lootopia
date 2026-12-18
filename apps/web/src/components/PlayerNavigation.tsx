import { Link } from '@tanstack/react-router';

import { bottomNavLinkClass } from '@/components/nav-link-class';

import type { JSX, ReactNode } from 'react';

const ICON_PROPS = {
  'aria-hidden': true,
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const NO_SPACES: readonly { to: '/admin' | '/organizer'; label: string }[] = [];

/**
Bottom bar of the player screens (mockup J03): « Mes chasses », « Chasses » (catalogue) and « Profil ».
The « Boutique » entry of the mockup waits for its screen (J09, not validated yet).
`visitor`: only « Chasses » (the catalogue is the one entry open without a session).
`spaces`: back-office spaces the account's role opens (« Organisateur », « Administration »), the way back of the « Espace joueur » entry of the back-office menu.
`children`: extra entries (the design system page in development).
*/
export function PlayerNavigation({
  visitor = false,
  spaces = NO_SPACES,
  children,
}: Readonly<{
  visitor?: boolean;
  spaces?: readonly { to: '/admin' | '/organizer'; label: string }[];
  children?: ReactNode;
}>): JSX.Element {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 border-t border-muted bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-xl auto-cols-fr grid-flow-col gap-1 p-1">
        {visitor ? null : (
          <li>
            <Link to="/my-hunts" className={bottomNavLinkClass}>
              <svg {...ICON_PROPS}>
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M16 3v4M8 3v4M3 10h18" />
              </svg>
              Mes chasses
            </Link>
          </li>
        )}
        <li>
          <Link to="/hunts" className={bottomNavLinkClass}>
            <svg {...ICON_PROPS}>
              <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
            </svg>
            Chasses
          </Link>
        </li>
        {visitor ? null : (
          <li>
            <Link to="/profile" className={bottomNavLinkClass}>
              <svg {...ICON_PROPS}>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
              </svg>
              Profil
            </Link>
          </li>
        )}
        {spaces.map((space) => (
          <li key={space.to}>
            <Link to={space.to} className={bottomNavLinkClass}>
              {space.label}
            </Link>
          </li>
        ))}
        {children}
      </ul>
    </nav>
  );
}
