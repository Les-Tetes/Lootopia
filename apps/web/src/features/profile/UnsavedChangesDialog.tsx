import { useBlocker } from '@tanstack/react-router';
import { useId } from 'react';

import { Button } from '@/components/ui/button';

import type { JSX } from 'react';

/**
Asks before leaving a form with changes in progress (CU6.1, « Abandon de la saisie »): a link of the
application opens this confirmation; closing or reloading the tab opens the browser's own.
`shouldBlock` is read at the time of leaving.
*/
export function UnsavedChangesDialog({
  shouldBlock,
}: Readonly<{ shouldBlock: () => boolean }>): JSX.Element | null {
  const blocker = useBlocker({
    shouldBlockFn: () => shouldBlock(),
    enableBeforeUnload: shouldBlock,
    withResolver: true,
  });
  const titleId = useId();

  if (blocker.status !== 'blocked') {
    return null;
  }
  return (
    <div className="fixed inset-0 z-10 flex items-end justify-center bg-foreground/40 p-4 sm:items-center">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg bg-surface p-4 shadow-lg"
      >
        <p id={titleId} className="font-semibold">
          Abandonner les modifications en cours ?
        </p>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          {/* The focus goes to the safe choice when the dialog opens: Enter keeps the changes. */}
          <Button
            ref={(element) => {
              element?.focus();
            }}
            onClick={blocker.reset}
          >
            Continuer la saisie
          </Button>
          <Button variant="refuse" onClick={blocker.proceed}>
            Abandonner
          </Button>
        </div>
      </div>
    </div>
  );
}
