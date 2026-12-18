import { canReplayAfterRenewal, leaveClosedSession } from '@/features/auth/session-refresh';

import { getAccessToken } from './access-token';
import { API_BASE_URL, createApiClient } from './api-client';

/**
The API client shared by the whole application (routes under `/api/v1`, cahier § 8.6). On a 401 it renews the
session once and sends the call again (RG-17).
*/
export const api = createApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken,
  renewSession: canReplayAfterRenewal,
  onSessionLost: leaveClosedSession,
});
