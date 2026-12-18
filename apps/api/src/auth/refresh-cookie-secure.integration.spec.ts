// The refresh cookie outside development and test (production, staging, NODE_ENV unset): Secure.
import { describe, expect, it } from '@jest/globals';

import { useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp({ isRefreshCookieSecure: true });

describe('POST /auth/register: refresh cookie outside development', () => {
  it('register_withSecureRefreshCookie_setsSecureAttribute', async () => {
    const response = await auth.post('/auth/register', auth.registration());

    expect(response.status).toBe(201);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^refresh_token=[\da-f-]{36}\.[\w-]{43};/u);
    expect(cookie).toContain('Secure');
  });
});
