// Integration tests of the guard: Authorization header and protected files (RG-17).
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import { useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp();

describe('authentication guard: Authorization header', () => {
  it('guard_lowercaseBearerScheme_returns200', async () => {
    const { accessToken } = await auth.registeredPlayer();

    const response = await fetch(auth.url('/api/v1/test-protected'), {
      headers: { Authorization: `bearer ${accessToken}` },
    });

    expect(response.status).toBe(200);
  });

  it('guard_otherScheme_returns401', async () => {
    const { accessToken } = await auth.registeredPlayer();

    const response = await fetch(auth.url('/api/v1/test-protected'), {
      headers: { Authorization: `Basic ${accessToken}` },
    });

    expect(response.status).toBe(401);
  });
});

describe('authentication guard: files (P001-007)', () => {
  it('guard_fileWithoutToken_returns401', async () => {
    const response = await fetch(auth.url(`/api/v1/files/${randomUUID()}`));

    expect(response.status).toBe(401);
  });

  it('guard_fileWithValidToken_reachesTheAccessPolicies', async () => {
    const { accessToken } = await auth.registeredPlayer();

    const response = await fetch(auth.url(`/api/v1/files/${randomUUID()}`), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    // No policy grants an unknown file: 404, after the guard let the request through.
    expect(response.status).toBe(404);
  });
});
