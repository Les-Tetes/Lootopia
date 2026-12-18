import { useNavigate } from '@tanstack/react-router';

import { registerAccount } from '@/features/auth/auth-api';
import { homePathFor, startSession } from '@/features/auth/auth-session';
import { RegisterForm } from '@/features/auth/RegisterForm';
import { usePageTitle } from '@/lib/page-title';

import type { RegisterValues } from '@/features/auth/auth-schemas';
import type { JSX } from 'react';

/**
« Créer un compte » (CU1.1): the session opens at once and the player lands on the catalogue.
*/
export function RegisterPage(): JSX.Element {
  usePageTitle('Créer un compte');
  const navigate = useNavigate();
  const onSubmit = async (values: RegisterValues): Promise<void> => {
    const session = await registerAccount(values);
    startSession(session);
    await navigate({ to: homePathFor(session.user.roles) });
  };
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Créer un compte</h1>
      <RegisterForm onSubmit={onSubmit} />
    </>
  );
}
