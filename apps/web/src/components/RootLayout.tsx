import { Outlet, useRouter } from '@tanstack/react-router';
import { Fragment, useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { isRestoreFailed, subscribeRestoreFailed } from '@/features/auth/restore-failure';
import { retryRestore } from '@/features/auth/session-refresh';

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

// The retry of the notice: when it brings the session back, the page starts again (onSessionBack).
async function retryAndReload(
  onSessionBack: () => void,
  invalidate: () => Promise<void>,
): Promise<void> {
  if ((await retryRestore()) === 'refreshed') {
    onSessionBack();
  }
  await invalidate();
}

/**
Message shown when the session could not be restored for lack of network or server (the screens then show the
visitor state). The region is always in the page, so a screen reader announces the text when it appears.
It retries by itself when the network comes back.
*/
function SessionRestoreNotice({
  isFailed,
  onSessionBack,
}: Readonly<{ isFailed: boolean; onSessionBack: () => void }>): JSX.Element {
  const router = useRouter();
  useEffect(() => {
    if (!isFailed) {
      return;
    }
    const onOnline = (): void => {
      void retryAndReload(onSessionBack, async () => {
        await router.invalidate();
      });
    };
    addEventListener('online', onOnline);
    return (): void => {
      removeEventListener('online', onOnline);
    };
  }, [isFailed, onSessionBack, router]);
  return (
    <div role="status">
      {isFailed ? (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-muted bg-surface px-4 py-2 text-sm">
          <p>Connexion impossible : votre session n'a pas pu être rétablie.</p>
          <Button
            onClick={() => {
              void retryAndReload(onSessionBack, async () => {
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
  // Counts the sessions brought back by the retry. Only then does the page start again: a login or a renewal
  // that clears the notice must not remount the page (unsaved input would be lost).
  const [restoredCount, setRestoredCount] = useState(0);
  const onSessionBack = useCallback(() => {
    setRestoredCount((count) => count + 1);
  }, []);
  return (
    <>
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Aller au contenu
      </a>
      <SessionRestoreNotice isFailed={isFailed} onSessionBack={onSessionBack} />
      {/* The page starts again when the retry brings the session back: it read the visitor state at its first render. */}
      <Fragment key={restoredCount}>
        <Outlet />
      </Fragment>
    </>
  );
}
