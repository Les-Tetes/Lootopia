// Integration test of the session renewal (issue #26, RG-17, cahier § 8.3, Figure 8) on the whole
// API and a real database.
import { describe, expect, it } from '@jest/globals';

import { refreshCookieOf, useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp();

interface SessionRow {
  tokenHash: string;
  previousTokenHash: string | null;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

async function readSession(userId: string): Promise<SessionRow> {
  const [session] = await auth.database().query<SessionRow>(
    `SELECT jeton_hash AS "tokenHash", jeton_hash_precedent AS "previousTokenHash",
              date_derniere_utilisation AS "lastUsedAt",
              date_expiration AS "expiresAt", date_revocation AS "revokedAt"
       FROM session WHERE id_utilisateur = $1`,
    [userId],
  );
  if (session === undefined) {
    throw new Error(`No session for ${userId}`);
  }
  return session;
}

async function setSession(userId: string, assignment: string): Promise<void> {
  await auth
    .database()
    .query(`UPDATE session SET ${assignment} WHERE id_utilisateur = $1`, [userId]);
}

// The cookie is removed: empty value and an expiry date in the past, on the same path.
function expectClearedCookie(response: Response): void {
  const cookie = response.headers.get('set-cookie') ?? '';
  expect(refreshCookieOf(response)).toBe('');
  expect(cookie).toContain('Path=/api/v1/auth');
  expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
}

describe('POST /auth/refresh: rotation (RG-17)', () => {
  it('refresh_validCookie_returns200NewTokensAndRotatesTheSession', async () => {
    const player = await auth.registeredPlayer();
    const before = await readSession(player.id);

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(200);
    const json = (await response.json()) as { accessToken: string; user: unknown };
    expect(json.user).toMatchObject({ id: player.id, roles: ['JOUEUR'] });
    const newCookie = refreshCookieOf(response);
    expect(newCookie).not.toBe(player.refreshToken);
    expect(newCookie.split('.', 1)[0]).toBe(player.refreshToken.split('.', 1)[0]);
    const after = await readSession(player.id);
    expect(after.tokenHash).not.toBe(before.tokenHash);
    expect(after.previousTokenHash).toBe(before.tokenHash);
    expect(after.lastUsedAt.getTime()).toBeGreaterThan(before.lastUsedAt.getTime());
    expect(after.expiresAt.getTime()).toBeGreaterThan(before.expiresAt.getTime());
    expect(after.revokedAt).toBeNull();
    const protectedResponse = await auth.getProtected(json.accessToken);
    expect(protectedResponse.status).toBe(200);
  });

  it('refresh_cookie_isHttpOnlyStrictAndLimitedToTheAuthPath', async () => {
    const player = await auth.registeredPlayer();

    const response = await auth.refresh(player.refreshToken);

    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^refresh_token=[\da-f-]{36}\.[\w-]{43};/u);
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('refresh_newCookie_canBeUsedForTheNextRenewal', async () => {
    const player = await auth.registeredPlayer();
    const first = await auth.refresh(player.refreshToken);

    const second = await auth.refresh(refreshCookieOf(first));

    expect(second.status).toBe(200);
  });
});

describe('POST /auth/refresh: reused token (RG-17)', () => {
  it('refresh_alreadyUsedToken_returns401AndClosesTheSession', async () => {
    const player = await auth.registeredPlayer();
    const rotated = await auth.refresh(player.refreshToken);
    const { accessToken } = (await rotated.json()) as { accessToken: string };

    const reuse = await auth.refresh(player.refreshToken);

    expect(reuse.status).toBe(401);
    await expect(reuse.json()).resolves.toMatchObject({ code: 'UNAUTHENTICATED' });
    expectClearedCookie(reuse);
    const session = await readSession(player.id);
    expect(session.revokedAt).not.toBeNull();
    // The thief or the owner: whoever holds the new token is logged out too.
    const newTokenRefresh = await auth.refresh(refreshCookieOf(rotated));
    expect(newTokenRefresh.status).toBe(401);
    const protectedResponse = await auth.getProtected(accessToken);
    expect(protectedResponse.status).toBe(401);
  });

  it('refresh_twoConcurrentRequestsWithTheSameToken_atMostOneSucceeds', async () => {
    const player = await auth.registeredPlayer();

    const responses = await Promise.all([
      auth.refresh(player.refreshToken),
      auth.refresh(player.refreshToken),
    ]);

    const statuses = responses.map((response) => response.status).toSorted((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);
    // The second one presents the token the first one replaced: a reuse, the session closes.
    const session = await readSession(player.id);
    expect(session.revokedAt).not.toBeNull();
  });

  it('refresh_twoConcurrentRequestsWithAWrongSecret_leaveTheSessionUsable', async () => {
    const player = await auth.registeredPlayer();
    const forged = `${player.refreshToken.split('.', 1)[0] ?? ''}.${'f'.repeat(43)}`;

    const responses = await Promise.all([auth.refresh(forged), auth.refresh(forged)]);

    expect(responses.map((response) => response.status)).toEqual([401, 401]);
    const valid = await auth.refresh(player.refreshToken);
    expect(valid.status).toBe(200);
  });
});

describe('POST /auth/refresh: secret that was never the previous one (RG-17)', () => {
  it('refresh_validSessionIdWithUnknownSecret_returns401ClearsCookieAndLeavesTheSession', async () => {
    const player = await auth.registeredPlayer();
    const before = await readSession(player.id);
    const forged = `${player.refreshToken.split('.', 1)[0] ?? ''}.${'f'.repeat(43)}`;

    const response = await auth.refresh(forged);

    expect(response.status).toBe(401);
    expectClearedCookie(response);
    expect(await readSession(player.id)).toEqual(before);
    const valid = await auth.refresh(player.refreshToken);
    expect(valid.status).toBe(200);
  });

  it('refresh_tokenTwoRenewalsOld_returns401WithoutClosingTheSession', async () => {
    const player = await auth.registeredPlayer();
    const first = await auth.refresh(player.refreshToken);
    const second = await auth.refresh(refreshCookieOf(first));

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(401);
    const session = await readSession(player.id);
    expect(session.revokedAt).toBeNull();
    const current = await auth.refresh(refreshCookieOf(second));
    expect(current.status).toBe(200);
  });
});

describe('POST /auth/refresh: closed session or inactive account', () => {
  it('refresh_revokedSession_returns401AndClearsTheCookie', async () => {
    const player = await auth.registeredPlayer();
    await setSession(player.id, 'date_revocation = now()');

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(401);
    expectClearedCookie(response);
  });

  it('refresh_expiredSession_returns401AndClearsTheCookie', async () => {
    const player = await auth.registeredPlayer();
    await setSession(player.id, "date_expiration = now() - interval '1 second'");

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(401);
    expectClearedCookie(response);
  });

  it('refresh_suspendedAccount_returns401AndClearsTheCookie', async () => {
    const player = await auth.registeredPlayer();
    await auth
      .database()
      .query("UPDATE utilisateur SET statut_compte = 'SUSPENDU' WHERE id_utilisateur = $1", [
        player.id,
      ]);

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(401);
    expectClearedCookie(response);
  });

  it('refresh_bannedAccount_returns401', async () => {
    const player = await auth.registeredPlayer();
    await auth
      .database()
      .query("UPDATE utilisateur SET statut_compte = 'BANNI' WHERE id_utilisateur = $1", [
        player.id,
      ]);

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(401);
  });

  it('refresh_noCookie_returns401', async () => {
    const response = await auth.refresh();

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('refresh_unknownSession_returns401', async () => {
    const response = await auth.refresh(`00000000-0000-4000-8000-000000000000.${'a'.repeat(43)}`);

    expect(response.status).toBe(401);
  });
});

describe('POST /auth/refresh: Origin check (CSRF, cahier § 8.3)', () => {
  it('refresh_foreignOrigin_returns403AndLeavesTheSessionUnchanged', async () => {
    const player = await auth.registeredPlayer();
    const before = await readSession(player.id);

    const response = await auth.refresh(player.refreshToken, 'https://evil.example');

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ code: 'ORIGIN_REFUSED' });
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(await readSession(player.id)).toEqual(before);
  });

  it('refresh_withoutOrigin_returns403', async () => {
    const player = await auth.registeredPlayer();

    const response = await fetch(auth.url('/api/v1/auth/refresh'), {
      method: 'POST',
      headers: { Cookie: `refresh_token=${player.refreshToken}` },
    });

    expect(response.status).toBe(403);
  });
});
