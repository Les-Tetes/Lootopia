import { Outlet, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

import type { JSX } from 'react';

export const MAIN_CONTENT_ID = 'main-content';

/**
Moves the focus to the main content after each navigation, so keyboard and screen reader users
land on the new page instead of staying on the link they used (the first load is left alone).
*/
function useFocusMainOnNavigation(): void {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe('onResolved', ({ pathChanged, fromLocation }) => {
        if (pathChanged && fromLocation !== undefined) {
          document.querySelector<HTMLElement>(`#${MAIN_CONTENT_ID}`)?.focus();
        }
      }),
    [router],
  );
}

/**
Root of every page: « skip to content » link (first focusable element) and focus handling.
*/
export function RootLayout(): JSX.Element {
  useFocusMainOnNavigation();
  return (
    <>
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Aller au contenu
      </a>
      <Outlet />
    </>
  );
}
