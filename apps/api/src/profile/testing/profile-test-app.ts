// Shared setup of the profile integration tests: the whole API on a real PostgreSQL server (see
// auth-test-app.ts), its own upload directory, and the consents of the test accounts removed after each test
// (the consent history refuses the deletion of its account otherwise).
import { rm } from 'node:fs/promises';

import { afterAll, afterEach } from '@jest/globals';

import { useAuthTestApp } from '../../auth/testing/auth-test-app';

import type { AuthTestApp, RegisteredPlayer } from '../../auth/testing/auth-test-app';

export interface ProfileTestApp extends AuthTestApp {
  // A registered player whose consents are removed after the test.
  player: () => Promise<RegisteredPlayer>;
  me: (player: RegisteredPlayer, method?: string, body?: unknown) => Promise<Response>;
  uploadAvatar: (player: RegisteredPlayer, content: Buffer, type: string) => Promise<Response>;
  readFile: (player: RegisteredPlayer, fileId: string) => Promise<Response>;
}

// The JSON body of a response, typed by the test.
export async function bodyOf<T>(response: Promise<Response> | Response): Promise<T> {
  const resolved = await response;
  return (await resolved.json()) as T;
}

function authorization(registered: RegisteredPlayer): Record<string, string> {
  return { Authorization: `Bearer ${registered.accessToken}` };
}

// `directory`: absolute path of the uploads of the calling file, removed after its tests.
export function useProfileTestApp(directory: string): ProfileTestApp {
  const auth = useAuthTestApp({ filesDirectory: directory });
  const userIds: string[] = [];
  afterEach(async () => {
    await auth
      .database()
      .query('DELETE FROM consentement WHERE id_utilisateur = ANY($1)', [userIds.splice(0)]);
  });
  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const player = async (): Promise<RegisteredPlayer> => {
    const registered = await auth.registeredPlayer();
    userIds.push(registered.id);
    return registered;
  };
  const me = async (
    registered: RegisteredPlayer,
    method = 'GET',
    body?: unknown,
  ): Promise<Response> =>
    await fetch(auth.url('/api/v1/me'), {
      method,
      headers: { ...authorization(registered), 'Content-Type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  const uploadAvatar = async (
    registered: RegisteredPlayer,
    content: Buffer,
    type: string,
  ): Promise<Response> => {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(content)], { type }), 'avatar.png');
    return await fetch(auth.url('/api/v1/me/avatar'), {
      method: 'PUT',
      headers: authorization(registered),
      body: form,
    });
  };
  const readFile = async (registered: RegisteredPlayer, fileId: string): Promise<Response> =>
    await fetch(auth.url(`/api/v1/files/${fileId}`), { headers: authorization(registered) });
  return { ...auth, player, me, uploadAvatar, readFile };
}
