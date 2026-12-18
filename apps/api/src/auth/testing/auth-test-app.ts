// Shared setup of the authentication integration tests: the whole API (AppModule, global guard)
// on a real PostgreSQL server, plus a protected test route. Needs DATABASE_URL: from the environment
// (CI) or from apps/api/.env (`docker compose up -d`).
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll } from '@jest/globals';
import { Controller, Get, Module, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createTestEnvironment } from '../../config/testing/test-environment';
import { configureApp } from '../../configure-app';
import { DatabaseService } from '../../database/database.service';
import { readTestDatabaseUrl } from '../../database/testing/test-database-url';

import type { Environment } from '../../config/environment';
import type { AuthenticatedUser } from '../auth.guard';
import type { INestApplication, Type } from '@nestjs/common';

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

async function startApp(
  overrides: Partial<Environment>,
  imports: Type[],
): Promise<INestApplication> {
  const { AppModule } = await appModule;
  const environment = createTestEnvironment({
    databaseUrl: await readTestDatabaseUrl(),
    ...overrides,
  });
  const moduleReference = await Test.createTestingModule({
    imports: [AppModule.forRoot(environment), TestProtectedModule, ...imports],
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
}

export interface AuthTestApp {
  database: () => DatabaseService;
  url: (path: string) => string;
  // A unique e-mail, whose account is deleted after the tests of the file.
  uniqueEmail: () => string;
  registration: (overrides?: Record<string, unknown>) => Record<string, unknown>;
  post: (path: string, body: unknown) => Promise<Response>;
  getProtected: (accessToken: string) => Promise<Response>;
  registeredPlayer: () => Promise<RegisteredPlayer>;
  // The running application, for its providers (DiscoveryService...).
  app: () => INestApplication;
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

// Starts the API before the tests of the calling file, deletes their accounts and stops it after.
// The test environment (refresh cookie not Secure, as in development; high rate limit) unless overridden.
// `imports`: extra modules of the calling file, for example test controllers.
export function useAuthTestApp(
  environment: Partial<Environment> = {},
  imports: Type[] = [],
): AuthTestApp {
  const state: { app?: INestApplication; baseUrl: string; emails: string[] } = {
    baseUrl: '',
    emails: [],
  };
  beforeAll(async () => {
    state.app = await startApp(environment, imports);
    state.baseUrl = await state.app.getUrl();
  }, 30_000);
  afterAll(async () => {
    if (state.app === undefined) {
      return;
    }
    await deleteAccounts(state.app.get(DatabaseService), state.emails);
    await state.app.close();
  });
  const app = (): INestApplication => {
    if (state.app === undefined) {
      throw new Error('The test API is only available inside a test.');
    }
    return state.app;
  };
  const database = (): DatabaseService => app().get(DatabaseService);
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
  const registeredPlayer = async (): Promise<RegisteredPlayer> => {
    const body = registration();
    const response = await post('/auth/register', body);
    const json = (await response.json()) as { accessToken: string; user: { id: string } };
    return { id: json.user.id, email: String(body['email']), accessToken: json.accessToken };
  };
  return { database, url, uniqueEmail, registration, post, getProtected, registeredPlayer, app };
}
