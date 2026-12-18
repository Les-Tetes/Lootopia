import { useId } from 'react';

import type { JSX } from 'react';

export interface ConsentSwitchProperties {
  title: string;
  description: string;
  // The choice as stored by the API.
  isGranted: boolean;
  // A save is in progress: the switch ignores clicks and says it is busy (it keeps the focus).
  isBusy: boolean;
  onToggle: (isGranted: boolean) => void;
}

/**
A consent as a switch (mockup J11): what it is for under its title, the state read by screen readers
(« activé / désactivé »). It shows the stored choice; a click asks to save the other one.
*/
export function ConsentSwitch({
  title,
  description,
  isGranted,
  isBusy,
  onToggle,
}: Readonly<ConsentSwitchProperties>): JSX.Element {
  const inputId = useId();
  const descriptionId = `${inputId}-description`;
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={inputId} className="block text-sm font-semibold">
          {title}
        </label>
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      <input
        id={inputId}
        type="checkbox"
        role="switch"
        checked={isGranted}
        aria-describedby={descriptionId}
        aria-disabled={isBusy}
        aria-busy={isBusy}
        // Off: outlined track and dark knob; on: green track and white knob (3:1 against the card each way).
        className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-border bg-surface transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-border before:transition-transform before:content-[''] checked:border-accept checked:bg-accept checked:before:translate-x-5 checked:before:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-wait aria-disabled:opacity-60"
        onChange={(event) => {
          if (!isBusy) {
            onToggle(event.target.checked);
          }
        }}
      />
    </div>
  );
}
