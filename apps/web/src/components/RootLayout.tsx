import { Outlet, useRouter } from '@tanstack/react-router';
import { Fragment, useEffect, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import {
  isRestoreFailed,
  retryRestore,
  subscribeRestoreFailed,
} from '@/features/auth/session-refresh';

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
Message shown when the session could not be restored for lack of network or server (the screens then show the
visitor state). The region is always in the page, so a screen reader announces the text when it appears.
It retries by itself when the network comes back.
*/
function SessionRestoreNotice({ isFailed }: Readonly<{ isFailed: boolean }>): JSX.Element {
  const router = useRouter();
  useEffect(() => {
    if (!isFailed) {
      return;
    }
    const onOnline = (): void => {
      void retryRestore().then(async () => {
        await router.invalidate();
      });
    };
    addEventListener('online', onOnline);
    return (): void => {
      removeEventListener('online', onOnline);
    };
  }, [isFailed, router]);
  return (
    <div role="status">
      {isFailed ? (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-muted bg-surface px-4 py-2 text-sm">
          <p>Connexion impossible : votre session n'a pas pu être rétablie.</p>
          <Button
            onClick={() => {
              void retryRestore().then(async () => {
                await router.invalidate();
              });
            }}
          >
            Réessayer
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
Root of every page: « skip to content » link (first focusable element) and focus handling.
*/
export function RootLayout(): JSX.Element {
  useFocusMainOnNavigation();
  const isFailed = useSyncExternalStore(subscribeRestoreFailed, isRestoreFailed);
  return (
    <>
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Aller au contenu
      </a>
      <SessionRestoreNotice isFailed={isFailed} />
      {/* The page starts again when the session comes back: it read the visitor state at its first render. */}
      <Fragment key={String(isFailed)}>
        <Outlet />
      </Fragment>
    </>
  );
}
