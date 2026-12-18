// Integration test of the login and of the authentication guard (issue #25, CU1.2, RG-17)
// on the whole API and a real database.
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from '@jest/globals';

import { PASSWORD, useAuthTestApp, WRONG_PASSWORD } from './testing/auth-test-app';

const auth = useAuthTestApp({ trustedProxyHops: 1 });
// The delay test has its own client: an IP address gets 20 login attempts only (RG-18).
const DELAY_TEST_IP = '203.0.113.2';

async function protectedStatus(accessToken: string): Promise<number> {
  const response = await auth.getProtected(accessToken);
  return response.status;
}

async function timeWrongLogin(email: string): Promise<number> {
  const start = performance.now();
  await logIn(email, WRONG_PASSWORD, DELAY_TEST_IP);
  return performance.now() - start;
}

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

async function readAccount(id: string): Promise<{ nickname: string; lastLoginAt: Date }> {
  const [account] = await auth
    .database()
    .query<{ nickname: string; lastLoginAt: Date }>(
      'SELECT pseudo AS "nickname", derniere_connexion_le AS "lastLoginAt" FROM utilisateur WHERE id_utilisateur = $1',
      [id],
    );
  if (account === undefined) {
    throw new Error(`No account ${id}`);
  }
  return account;
}

// Sets the sanction columns of an account (statut_compte holds the database code: SUSPENDU, BANNI).
async function sanction(
  id: string,
  status: 'SUSPENDU' | 'BANNI',
  reason: string | null = null,
  endsAt: Date | null = null,
): Promise<void> {
  await auth
    .database()
    .query(
      'UPDATE utilisateur SET statut_compte = $2, motif_sanction = $3, fin_suspension = $4 WHERE id_utilisateur = $1',
      [id, status, reason, endsAt],
    );
}

async function logIn(email: string, password: string, clientIp?: string): Promise<Response> {
  return await auth.post('/auth/login', { email, password }, clientIp);
}

describe('POST /auth/login (CU1.2)', () => {
  it('login_emailWithNulCharacter_returns401NotServerError', async () => {
    const response = await logIn('a\0b@example.com', PASSWORD);

    expect(response.status).toBe(401);
  });

  it('login_validCredentials_returns200OpensSessionAndUpdatesLastLogin', async () => {
    const { email, id } = await auth.registeredPlayer();
    const before = await readAccount(id);

    const response = await logIn(` ${email.toUpperCase()} `, PASSWORD);

    expect(response.status).toBe(200);
    const json = (await response.json()) as { accessToken: string; user: unknown };
    expect(json.user).toEqual({ id, nickname: before.nickname, roles: ['JOUEUR'] });
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    const after = await readAccount(id);
    const sessions = await auth
      .database()
      .query<{ tokenHash: string }>(
        'SELECT jeton_hash AS "tokenHash" FROM session WHERE id_utilisateur = $1',
        [id],
      );
    expect(after.lastLoginAt.getTime()).toBeGreaterThan(before.lastLoginAt.getTime());
    expect(sessions).toHaveLength(2);
    expect(sessions.every((session) => /^[\da-f]{64}$/u.test(session.tokenHash))).toBe(true);
    expect(await protectedStatus(json.accessToken)).toBe(200);
  });

  it('login_unknownEmailOrWrongPassword_sameAnswer401', async () => {
    const { email } = await auth.registeredPlayer();

    const wrongPassword = await logIn(email, WRONG_PASSWORD);
    const unknownEmail = await logIn(`nobody-${randomUUID()}@example.test`, PASSWORD);

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    const [wrongBody, unknownBody] = await Promise.all([wrongPassword.json(), unknownEmail.json()]);
    expect(wrongBody).toEqual(unknownBody);
    expect(wrongBody).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      detail: 'Invalid credentials.',
    });
  });
});

describe('POST /auth/login: delay (CU1.2)', () => {
  it('login_unknownEmail_takesAboutAsLongAsWrongPassword', async () => {
    const { email } = await auth.registeredPlayer();
    // Warm-up, then the median of several runs of each: five failures at most for the known e-mail, the
    // sixth would be blocked without a password check.
    await timeWrongLogin(`nobody-${randomUUID()}@example.test`);
    const known: number[] = [];
    const unknown: number[] = [];
    for (let run = 0; run < 5; run += 1) {
      known.push(await timeWrongLogin(email));
      unknown.push(await timeWrongLogin(`nobody-${randomUUID()}@example.test`));
    }

    // An answer without the Argon2 check would be about ten times faster.
    expect(median(unknown)).toBeGreaterThan(median(known) * 0.5);
  });
});

describe('POST /auth/login: sanctioned account (RG-13)', () => {
  it('login_suspendedAccount_returns403WithReasonAndEndDate', async () => {
    const { email, id } = await auth.registeredPlayer();
    const endsAt = new Date(Date.now() + 86_400_000);
    await sanction(id, 'SUSPENDU', 'Spam', endsAt);

    const response = await logIn(email, PASSWORD);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      code: 'ACCOUNT_SUSPENDED',
      reason: 'Spam',
      suspensionEndsAt: endsAt.toISOString(),
    });
  });

  it('login_bannedAccount_returns403WithReason', async () => {
    const { email, id } = await auth.registeredPlayer();
    await sanction(id, 'BANNI', 'Cheating');

    const response = await logIn(email, PASSWORD);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      code: 'ACCOUNT_BANNED',
      reason: 'Cheating',
    });
  });

  it('login_bannedAccountWrongPassword_returns401WithoutStatus', async () => {
    const { email, id } = await auth.registeredPlayer();
    await sanction(id, 'BANNI');

    const response = await logIn(email, WRONG_PASSWORD);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});

describe('authentication guard (RG-17)', () => {
  it('guard_validToken_returns200WithUser', async () => {
    const { accessToken, id } = await auth.registeredPlayer();

    const response = await auth.getProtected(accessToken);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ id, roles: ['JOUEUR'] });
  });

  it('guard_noToken_returns401', async () => {
    const response = await fetch(auth.url('/api/v1/test-protected'));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('guard_malformedToken_returns401', async () => {
    expect(await protectedStatus('not-a-jwt')).toBe(401);
  });

  it('guard_revokedSession_returns401OnTheNextRequest', async () => {
    const { accessToken, id } = await auth.registeredPlayer();
    expect(await protectedStatus(accessToken)).toBe(200);

    await auth
      .database()
      .query('UPDATE session SET date_revocation = now() WHERE id_utilisateur = $1', [id]);

    expect(await protectedStatus(accessToken)).toBe(401);
  });

  it('guard_accountSuspendedAfterLogin_returns401', async () => {
    const { accessToken, id } = await auth.registeredPlayer();

    await sanction(id, 'SUSPENDU');

    expect(await protectedStatus(accessToken)).toBe(401);
  });

  it('guard_publicHealthRoute_needsNoToken', async () => {
    const response = await fetch(auth.url('/health'));

    expect(response.status).toBe(200);
  });
});
