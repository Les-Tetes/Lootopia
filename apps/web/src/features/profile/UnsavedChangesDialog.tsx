import { useBlocker } from '@tanstack/react-router';
import { useEffect, useEffectEvent, useId, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '@/components/ui/button';

import type { JSX } from 'react';

interface ConfirmLeaveProperties {
  onContinue: () => void;
  onAbandon: () => void;
}

// Makes the rest of the page unreachable (keyboard, pointer, screen reader) while the dialog is open.
function makePageInert(dialog: HTMLElement): () => void {
  const others = [...document.body.children].filter(
    (element) => element !== dialog && !element.hasAttribute('inert'),
  );
  for (const element of others) {
    element.setAttribute('inert', '');
  }
  return (): void => {
    for (const element of others) {
      element.removeAttribute('inert');
    }
  };
}

// Tab stays on the buttons of the dialog: after the last it goes to the first, Shift+Tab the other way.
function keepFocusInside(event: KeyboardEvent, buttons: readonly HTMLElement[]): void {
  const next =
    buttons.findIndex((button) => button === document.activeElement) + (event.shiftKey ? -1 : 1);
  if (next >= 0 && next < buttons.length) {
    return;
  }
  event.preventDefault();
  buttons.at(next < 0 ? -1 : 0)?.focus();
}

// Modal behaviour of the dialog `overlay`: the safe button takes the focus, the page behind is inert,
// Tab stays inside, Escape calls `onEscape`, and the focus goes back to where it was when the dialog closes.
function useModal(element: HTMLElement | null, onEscape: () => void): void {
  // The element that had the focus when the dialog opened (read while rendering, before it moves).
  const [opener] = useState(() => document.activeElement);
  const escape = useEffectEvent(onEscape);
  useEffect(() => {
    if (element === null) {
      return;
    }
    const buttons = [...element.querySelectorAll<HTMLElement>('button')];
    buttons.at(0)?.focus();
    const restoreInert = makePageInert(element);
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        escape();
      } else if (event.key === 'Tab') {
        keepFocusInside(event, buttons);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return (): void => {
      document.removeEventListener('keydown', onKeyDown);
      restoreInert();
      // Back to where the user was (nothing to restore when the page was left).
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, [element, opener]);
}

function ConfirmLeaveDialog({
  onContinue,
  onAbandon,
}: Readonly<ConfirmLeaveProperties>): JSX.Element {
  const titleId = useId();
  const descriptionId = useId();
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  useModal(overlay, onContinue);

  return createPortal(
    <div
      ref={setOverlay}
      className="fixed inset-0 z-10 flex items-end justify-center bg-foreground/40 p-4 sm:items-center"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg bg-surface p-4 shadow-lg"
      >
        <div className="flex flex-col gap-1">
          <p id={titleId} className="font-semibold">
            Abandonner les modifications en cours ?
          </p>
          <p id={descriptionId} className="text-sm text-muted-foreground">
            Vos modifications ne sont pas encore enregistrées.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button onClick={onContinue}>Continuer la saisie</Button>
          <Button variant="refuse" onClick={onAbandon}>
            Abandonner
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
Asks before leaving a form with changes in progress (CU6.1, « Abandon de la saisie »): a link of the
application opens this confirmation; closing or reloading the tab opens the browser's own.
`shouldBlock` is read at the time of leaving. The confirmation is a modal dialog: the page behind is
inert, Tab stays on its buttons, Escape keeps the input (like « Continuer la saisie ») and the focus
goes back to the link that opened it.
*/
export function UnsavedChangesDialog({
  shouldBlock,
}: Readonly<{ shouldBlock: () => boolean }>): JSX.Element | null {
  const blocker = useBlocker({
    shouldBlockFn: () => shouldBlock(),
    enableBeforeUnload: shouldBlock,
    withResolver: true,
  });

  return blocker.status === 'blocked' ? (
    <ConfirmLeaveDialog onContinue={blocker.reset} onAbandon={blocker.proceed} />
  ) : null;
}
