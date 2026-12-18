// Sign-up and login are under the global rate limit of the API (P001-063): beyond it, 429 before any
// password is hashed, so a single client cannot fill the hashing queues (503 AUTH_BUSY) on its own.
import { describe, expect, it } from '@jest/globals';

import { useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp({ rateLimit: { limit: 2, windowMs: 60_000 } });

describe('POST /auth/login and /auth/register: global rate limit', () => {
  it('authRoutes_beyondTheLimit_answer429ProblemDetails', async () => {
    const credentials = { email: auth.uniqueEmail(), password: 'Wrong-password-1' };

    const first = await auth.post('/auth/login', credentials);
    const second = await auth.post('/auth/register', auth.registration());
    const login = await auth.post('/auth/login', credentials);
    const register = await auth.post('/auth/register', auth.registration());

    expect([first.status, second.status, login.status, register.status]).toEqual([
      401, 201, 429, 429,
    ]);
    expect(login.headers.get('retry-after')).toMatch(/^\d+$/u);
    await expect(login.json()).resolves.toMatchObject({ status: 429, code: 'TOO_MANY_REQUESTS' });
  });
});
