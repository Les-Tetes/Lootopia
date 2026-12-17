import { PASSWORD_CRITERIA } from './password-criteria';

import type { JSX } from 'react';

/**
Criteria of RG-01 under the password field, met or not as the user types. Not a live region:
the list is read with the field (aria-describedby); the missing criteria are announced on submit.
*/
export function PasswordCriteriaList({
  id,
  password,
}: Readonly<{ id: string; password: string }>): JSX.Element {
  return (
    <div id={id} className="text-sm">
      <p className="text-muted-foreground">Le mot de passe doit contenir :</p>
      <ul className="mt-1 flex flex-col gap-1">
        {PASSWORD_CRITERIA.map((criterion) => {
          const isMet = criterion.isMet(password);
          return (
            <li
              key={criterion.id}
              className={isMet ? 'text-accept' : 'text-muted-foreground'}
              data-met={isMet}
            >
              <span aria-hidden="true">{isMet ? '✓ ' : '○ '}</span>
              {criterion.label}
              <span className="sr-only">{isMet ? ' : respecté' : ' : manquant'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
