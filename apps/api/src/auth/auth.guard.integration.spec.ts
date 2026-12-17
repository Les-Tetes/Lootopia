// Integration tests of the guard on public routes and of the Authorization header (RG-17).
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import { useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp();

async function publicCaller(authorization?: string): Promise<{ status: number; userId: unknown }> {
  const response = await fetch(auth.url('/api/v1/test-protected/public'), {
    headers: authorization === undefined ? {} : { Authorization: authorization },
  });
  const body = (await response.json()) as { userId: unknown };
  return { status: response.status, userId: body.userId };
}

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

describe('authentication guard: public routes', () => {
  it('guard_publicRouteWithoutToken_passesAnonymously', async () => {
    await expect(publicCaller()).resolves.toEqual({ status: 200, userId: null });
  });

  it('guard_publicRouteWithValidToken_setsTheCaller', async () => {
    const { accessToken, id } = await auth.registeredPlayer();

    await expect(publicCaller(`Bearer ${accessToken}`)).resolves.toEqual({
      status: 200,
      userId: id,
    });
  });

  it('guard_publicRouteWithRevokedSession_passesAnonymously', async () => {
    const { accessToken, id } = await auth.registeredPlayer();
    await auth
      .prisma()
      .session.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } });

    await expect(publicCaller(`Bearer ${accessToken}`)).resolves.toEqual({
      status: 200,
      userId: null,
    });
  });

  it('guard_fileRouteWithoutToken_isNotRefusedByTheGuard', async () => {
    // An <img> sends no token: the access policies answer (404 here, no file), not the guard.
    const response = await fetch(auth.url(`/api/v1/files/${randomUUID()}`));

    expect(response.status).toBe(404);
  });
});
