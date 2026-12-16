import { getAccessToken } from './access-token';
import { createApiClient } from './api-client';

/**
The API client shared by the whole application (routes under `/api/v1`, cahier § 8.6).
*/
export const api = createApiClient({ baseUrl: '/api/v1', getAccessToken });
