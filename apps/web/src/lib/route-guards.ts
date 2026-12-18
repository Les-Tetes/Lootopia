import { redirect } from '@tanstack/react-router';

import { getSessionUser, homePathFor } from '@/features/auth/auth-session';

/**
A signed-in user has no use for the landing page or the sign-up and login forms (CU1.1): they go to their role's home.
*/
export function redirectSignedInUser(): void {
  const user = getSessionUser();
  if (user !== null) {
    // `throw: true`: TanStack Router throws the redirect itself.
    redirect({ to: homePathFor(user.roles), throw: true });
  }
}

/**
Pages of a signed-in user: a visitor goes to the login form.
No role check: every account is a player (cahier § 4.2, « Joueur : utilisateur authentifié »), administrators included.
*/
export function requireSignedInUser(): void {
  if (getSessionUser() === null) {
    redirect({ to: '/login', throw: true });
  }
}
