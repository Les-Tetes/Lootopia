import { useNavigate } from '@tanstack/react-router';

import { logIn } from '@/features/auth/auth-api';
import { homePathFor, startSession } from '@/features/auth/auth-session';
import { LoginForm } from '@/features/auth/LoginForm';
import { usePageTitle } from '@/lib/page-title';

import type { LoginValues } from '@/features/auth/auth-schemas';
import type { JSX } from 'react';

/**
« Se connecter » (CU1.2): after the login, the home of the user's role.
*/
export function LoginPage(): JSX.Element {
  usePageTitle('Se connecter');
  const navigate = useNavigate();
  const onSubmit = async (values: LoginValues): Promise<void> => {
    const session = await logIn(values);
    startSession(session);
    await navigate({ to: homePathFor(session.user.roles) });
  };
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Se connecter</h1>
      <LoginForm onSubmit={onSubmit} />
    </>
  );
}
