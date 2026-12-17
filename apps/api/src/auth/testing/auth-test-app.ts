// Shared setup of the authentication integration tests: the whole API (AppModule, global guard)
// on a real PostgreSQL server, plus a protected test route. Needs DATABASE_URL: from the environment
// (CI) or from apps/api/.env (`docker compose up -d`).
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

import { afterAll, beforeAll } from '@jest/globals';
import { Controller, Get, Module, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module';
import { configureApp } from '../../configure-app';
import { PrismaService } from '../../prisma/prisma.service';
import { isLocalDatabaseUrl } from '../../prisma/testing/local-database-url';
import { Public } from '../public.decorator';

import type { AuthenticatedUser } from '../auth.guard';
import type { INestApplication } from '@nestjs/common';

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

  // Stands for a public route that adapts to the caller (GET /files/{id}).
  @Public()
  @Get('public')
  public whoIsThere(@Req() request: { user?: AuthenticatedUser }): { userId: string | null } {
    return { userId: request.user?.id ?? null };
  }
}

@Module({ controllers: [TestProtectedController] })
class TestProtectedModule {}

async function readDatabaseUrl(): Promise<string> {
  let url = process.env['DATABASE_URL'];
  if (url === undefined || url === '') {
    url = parseEnv(await readFile('apps/api/.env', 'utf8'))['DATABASE_URL'];
  }
  if (url === undefined || !isLocalDatabaseUrl(url)) {
    throw new Error('DATABASE_URL must point to a local database to run the integration tests.');
  }
  return url;
}

async function startApp(): Promise<INestApplication> {
  const environment = {
    port: 0,
    databaseUrl: await readDatabaseUrl(),
    isApiDocumentationServed: false,
    filesDirectory: 'unused',
    jwtSecret: 'test-secret-of-at-least-32-chars!',
  };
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
}

export interface AuthTestApp {
  prisma: () => PrismaService;
  url: (path: string) => string;
  // A unique e-mail, whose account is deleted after the tests of the file.
  uniqueEmail: () => string;
  registration: (overrides?: Record<string, unknown>) => Record<string, unknown>;
  post: (path: string, body: unknown) => Promise<Response>;
  getProtected: (accessToken: string) => Promise<Response>;
  registeredPlayer: () => Promise<RegisteredPlayer>;
}

async function deleteAccounts(prisma: PrismaService, emails: string[]): Promise<void> {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId: { in: ids } } }),
    prisma.userRole.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
}

// Starts the API before the tests of the calling file, deletes their accounts and stops it after.
export function useAuthTestApp(): AuthTestApp {
  const state: { app?: INestApplication; baseUrl: string; emails: string[] } = {
    baseUrl: '',
    emails: [],
  };
  beforeAll(async () => {
    state.app = await startApp();
    state.baseUrl = await state.app.getUrl();
  });
  afterAll(async () => {
    if (state.app === undefined) {
      return;
    }
    await deleteAccounts(state.app.get(PrismaService), state.emails);
    await state.app.close();
  });
  const prisma = (): PrismaService => {
    if (state.app === undefined) {
      throw new Error('The test API is only available inside a test.');
    }
    return state.app.get(PrismaService);
  };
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
  return { prisma, url, uniqueEmail, registration, post, getProtected, registeredPlayer };
}
