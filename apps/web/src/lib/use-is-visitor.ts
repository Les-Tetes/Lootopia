import { useRouterState } from '@tanstack/react-router';

import { getSessionUser } from '@/features/auth/auth-session';

/**
Whether nobody is signed in. The session lives in module memory: subscribing to the location re-reads it
on each navigation, so a screen kept between pages stops showing signed-in entries once the session ended.
*/
export function useIsVisitor(): boolean {
  useRouterState({ select: (state) => state.location.href });
  return getSessionUser() === null;
}
