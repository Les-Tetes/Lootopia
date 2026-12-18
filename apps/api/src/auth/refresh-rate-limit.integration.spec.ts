// The session renewal is under the global rate limit of the API (P001-063, cahier § 8.3): beyond it, 429
// before the cookie is read (here the sign-up uses up a limit of 1), so the session is neither rotated, nor closed, nor its cookie cleared.
import { describe, expect, it } from '@jest/globals';

import { useAuthTestApp } from './testing/auth-test-app';

const auth = useAuthTestApp({ rateLimit: { limit: 1, windowMs: 60_000 } });

describe('POST /auth/refresh: global rate limit', () => {
  it('refresh_beyondTheGlobalLimit_answers429WithoutRotatingOrClearing', async () => {
    const player = await auth.registeredPlayer();
    const [before] = await auth
      .database()
      .query<{ tokenHash: string }>(
        'SELECT jeton_hash AS "tokenHash" FROM session WHERE id_utilisateur = $1',
        [player.id],
      );

    const response = await auth.refresh(player.refreshToken);

    expect(response.status).toBe(429);
    expect(response.headers.get('set-cookie')).toBeNull();
    await expect(response.json()).resolves.toMatchObject({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
    });
    const [after] = await auth
      .database()
      .query<{ tokenHash: string; revokedAt: Date | null }>(
        'SELECT jeton_hash AS "tokenHash", date_revocation AS "revokedAt" FROM session WHERE id_utilisateur = $1',
        [player.id],
      );
    expect(after).toEqual({ tokenHash: before?.tokenHash, revokedAt: null });
  });
});
