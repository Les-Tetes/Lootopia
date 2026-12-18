import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';

import { logIn } from '@/features/auth/auth-api';
import { homePathFor, startSession } from '@/features/auth/auth-session';
import { LoginForm } from '@/features/auth/LoginForm';
import { usePageTitle } from '@/lib/page-title';

import type { LoginValues } from '@/features/auth/auth-schemas';
import type { JSX } from 'react';

const EXPIRED_NOTICE_ID = 'session-expired-notice';

/**
Explains why the login screen appears after a closed session; focused so that a screen reader reads it first
(the page was loaded from scratch, so the focus would otherwise stay on the page body).
*/
function SessionExpiredNotice(): JSX.Element {
  useEffect(() => {
    document.querySelector<HTMLElement>(`#${EXPIRED_NOTICE_ID}`)?.focus();
  }, []);
  return (
    <p
      id={EXPIRED_NOTICE_ID}
      role="status"
      tabIndex={-1}
      className="mb-4 rounded-md border border-muted bg-surface p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      Votre session a expiré. Reconnectez-vous pour continuer.
    </p>
  );
}

/**
« Se connecter » (CU1.2): after the login, the home of the user's role.
*/
export function LoginPage(): JSX.Element {
  usePageTitle('Se connecter');
  const navigate = useNavigate();
  const { session: reason } = useSearch({ strict: false });
  const onSubmit = async (values: LoginValues): Promise<void> => {
    const session = await logIn(values);
    startSession(session);
    await navigate({ to: homePathFor(session.user.roles) });
  };
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Se connecter</h1>
      {reason === 'expired' ? <SessionExpiredNotice /> : null}
      <LoginForm onSubmit={onSubmit} />
    </>
  );
}
