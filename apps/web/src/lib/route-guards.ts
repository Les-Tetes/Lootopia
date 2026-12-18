import { redirect } from '@tanstack/react-router';

import { getSessionUser, homePathFor } from '@/features/auth/auth-session';
import { Role } from '@/lib/roles';

import type { DeniedSpace, RoleCode } from '@/lib/roles';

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

/**
Organizer and administration screens (cahier § 4.3, CU8.1): a visitor goes to the login form, a user without the role to
their own home. The page only hides what the API refuses anyway (403): the server checks the role on every call.
*/
export function requireRole(role: RoleCode): () => void {
  const denied: DeniedSpace = role === Role.Administrator ? 'admin' : 'organizer';
  return () => {
    const user = getSessionUser();
    if (user === null) {
      redirect({ to: '/login', throw: true });
    } else if (!user.roles.includes(role)) {
      // `denied` lets the home explain why the user landed there (RoleDeniedNotice).
      redirect({ to: homePathFor(user.roles), search: { denied }, throw: true });
    }
  };
}
