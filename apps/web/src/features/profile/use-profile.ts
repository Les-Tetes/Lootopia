import { useQuery } from '@tanstack/react-query';

import { fetchProfile, profileQueryKey } from './profile-api';

import type { Profile } from './profile-api';
import type { UseQueryResult } from '@tanstack/react-query';

/**
The profile of the signed-in user (`GET /me`), shared by the profile pages.
*/
export function useProfile(): UseQueryResult<Profile> {
  return useQuery({
    queryKey: profileQueryKey(),
    queryFn: async ({ signal }) => await fetchProfile(signal),
  });
}
