import { Outlet } from '@tanstack/react-router';

import { AppHeader } from '@/components/AppHeader';

import type { JSX } from 'react';

/**
Template of the sign-up and login forms (mockup J02): the player header, without the navigation bar of a signed-in player.
*/
export function VisitorLayout(): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-xl flex-1 px-5 py-6 focus:outline-none"
      >
        <Outlet />
      </main>
    </div>
  );
}
