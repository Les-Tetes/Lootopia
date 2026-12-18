// Shared setup of the authentication integration tests: the whole API (AppModule, global guard)
// on a real PostgreSQL server, plus a protected test route. Needs DATABASE_URL: from the environment
// (CI) or from apps/api/.env (`docker compose up -d`).
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll } from '@jest/globals';
import { Controller, Get, Module, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createTestEnvironment, TEST_PWA_ORIGIN } from '../../config/testing/test-environment';
import { configureApp } from '../../configure-app';
import { DatabaseService } from '../../database/database.service';
import { readTestDatabaseUrl } from '../../database/testing/test-database-url';

import type { Environment } from '../../config/environment';
import type { AuthenticatedUser } from '../auth.guard';
import type { INestApplication } from '@nestjs/common';

// Imported once @nestjs/common is loaded, as in health.integration.spec.ts: @nestjs/throttler (in AppModule)
// is a CommonJS package that requires the ES module @nestjs/common, which Jest refuses while it links imports.
const appModule = import('../../app.module.js');

// Generated per run: compliant with RG-01 (uppercase, digit, special character, 12+ characters).
export const PASSWORD = `Aa1!${randomUUID()}`;
export const WRONG_PASSWORD = `Bb2?${randomUUID()}`;

// Stands for any protected route (GET /me and the others come with later tickets).
@Controller('test-protected')
class TestProtectedController {
  @Get()
  public whoAmI(@Req() request: { user: AuthenticatedUser }): AuthenticatedUser {
    return request.user;
  }
}

@Module({ controllers: [TestProtectedController] })
class TestProtectedModule {}

async function startApp(overrides: Partial<Environment>): Promise<INestApplication> {
  const { AppModule } = await appModule;
  const environment = createTestEnvironment({
    databaseUrl: await readTestDatabaseUrl(),
    ...overrides,
  });
  const moduleReference = await Test.createTestingModule({
    imports: [AppModule.forRoot(environment), TestProtectedModule],
  }).compile();
  const app = moduleReference.createNestApplication();
  app.useLogger(false);
  configureApp(app, environment);
  await app.listen(0, '127.0.0.1');
  return app;
}

export interface RegisteredPlayer {
  id: string;
  email: string;
  accessToken: string;
  // Value of the refresh_token cookie set by the sign-up.
  refreshToken: string;
}

// Value of the refresh_token cookie of a Set-Cookie header ('' when it is cleared or missing).
export function refreshCookieOf(response: Response): string {
  return /refresh_token=([^;]*)/u.exec(response.headers.get('set-cookie') ?? '')?.[1] ?? '';
}

export interface AuthTestApp {
  database: () => DatabaseService;
  url: (path: string) => string;
  // A unique e-mail, whose account is deleted after the tests of the file.
  uniqueEmail: () => string;
  registration: (overrides?: Record<string, unknown>) => Record<string, unknown>;
  post: (path: string, body: unknown) => Promise<Response>;
  getProtected: (accessToken: string) => Promise<Response>;
  // POST /auth/refresh as the PWA sends it: its Origin, and the cookie when there is one.
  refresh: (refreshToken?: string, origin?: string) => Promise<Response>;
  registeredPlayer: () => Promise<RegisteredPlayer>;
}

async function deleteAccounts(database: DatabaseService, emails: string[]): Promise<void> {
  await database.transaction(async (transaction) => {
    const users = await transaction.query<{ id: string }>(
      'SELECT id_utilisateur AS id FROM utilisateur WHERE email = ANY($1)',
      [emails],
    );
    const ids = users.map((user) => user.id);
    await transaction.query('DELETE FROM session WHERE id_utilisateur = ANY($1)', [ids]);
    await transaction.query('DELETE FROM posseder WHERE id_utilisateur = ANY($1)', [ids]);
    await transaction.query('DELETE FROM utilisateur WHERE id_utilisateur = ANY($1)', [ids]);
  });
}

function startedApp(app: INestApplication | undefined): INestApplication {
  if (app === undefined) {
    throw new Error('The test API is only available inside a test.');
  }
  return app;
}

async function postRefresh(
  url: string,
  refreshToken: string | undefined,
  origin = TEST_PWA_ORIGIN,
): Promise<Response> {
  const headers: Record<string, string> = { Origin: origin };
  if (refreshToken !== undefined) {
    headers['Cookie'] = `refresh_token=${refreshToken}`;
  }
  return await fetch(url, { method: 'POST', headers });
}

async function readRegisteredPlayer(email: string, response: Response): Promise<RegisteredPlayer> {
  const json = (await response.json()) as { accessToken: string; user: { id: string } };
  return {
    id: json.user.id,
    email,
    accessToken: json.accessToken,
    refreshToken: refreshCookieOf(response),
  };
}

// Starts the API before the tests of the calling file, deletes their accounts and stops it after.
// The test environment (refresh cookie not Secure, as in development; high rate limit) unless overridden.
export function useAuthTestApp(environment: Partial<Environment> = {}): AuthTestApp {
  const state: { app?: INestApplication; baseUrl: string; emails: string[] } = {
    baseUrl: '',
    emails: [],
  };
  beforeAll(async () => {
    state.app = await startApp(environment);
    state.baseUrl = await state.app.getUrl();
  }, 30_000);
  afterAll(async () => {
    if (state.app === undefined) {
      return;
    }
    await deleteAccounts(state.app.get(DatabaseService), state.emails);
    await state.app.close();
  });
  const database = (): DatabaseService => startedApp(state.app).get(DatabaseService);
  const url = (path: string): string => `${state.baseUrl}${path}`;
  const uniqueEmail = (): string => {
    const email = `player-${randomUUID()}@example.test`;
    state.emails.push(email);
    return email;
  };
  const registration = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
    email: uniqueEmail(),
    nickname: `p_${randomUUID().slice(0, 12)}`,
    password: PASSWORD,
    acceptTerms: true,
    confirmMinimumAge: true,
    ...overrides,
  });
  const post = async (path: string, body: unknown): Promise<Response> =>
    await fetch(url(`/api/v1${path}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'jest' },
      body: JSON.stringify(body),
    });
  const getProtected = async (accessToken: string): Promise<Response> =>
    await fetch(url('/api/v1/test-protected'), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  const refresh = async (refreshToken?: string, origin?: string): Promise<Response> =>
    await postRefresh(url('/api/v1/auth/refresh'), refreshToken, origin);
  const registeredPlayer = async (): Promise<RegisteredPlayer> => {
    const body = registration();
    return await readRegisteredPlayer(String(body['email']), await post('/auth/register', body));
  };
  return {
    database,
    url,
    uniqueEmail,
    registration,
    post,
    getProtected,
    refresh,
    registeredPlayer,
  };
}
