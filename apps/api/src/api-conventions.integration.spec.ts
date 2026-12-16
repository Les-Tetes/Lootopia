// Integration test of the HTTP conventions (cahier § 8.6) on a real server.
// No database needed: the test controller never queries it.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Body, Controller, Get, Logger, Module, Post, Query } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';

import { configureApp } from './configure-app';
import { paginate, PaginationQuery } from './http/pagination';

import type { Paginated } from './http/pagination';
import type { INestApplication } from '@nestjs/common';

class CreateItemBody {
  @IsString()
  public name: string;
}

@Controller('items')
class ItemsController {
  @Get()
  public list(@Query() query: PaginationQuery): Paginated<string> {
    return paginate(['first'], 1, query);
  }

  @Post()
  public create(@Body() body: CreateItemBody): CreateItemBody {
    return body;
  }

  @Get('broken')
  public broken(): never {
    throw new Error('secret internal detail');
  }
}

@Module({ controllers: [ItemsController] })
class ItemsModule {}

async function startApp(isApiDocumentationServed: boolean): Promise<INestApplication> {
  const moduleReference = await Test.createTestingModule({ imports: [ItemsModule] }).compile();
  const app = moduleReference.createNestApplication();
  app.useLogger(false);
  configureApp(app, { port: 0, databaseUrl: 'postgresql://user@127.0.0.1:1/unused', isApiDocumentationServed });
  await app.listen(0, '127.0.0.1');
  startedApps.push(app);
  return app;
}

async function request(app: INestApplication, path: string, init?: RequestInit): Promise<Response> {
  return await fetch(`${await app.getUrl()}${path}`, init);
}

const startedApps: INestApplication[] = [];

afterEach(async () => {
  await Promise.all(startedApps.splice(0).map(async (app) => { await app.close(); }));
});

describe('API conventions: prefix, pagination and errors (integration)', () => {
  it('serves the routes under /api/v1 with a paginated list', async () => {
    const app = await startApp(true);

    const response = await request(app, '/api/v1/items');

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: ['first'], meta: { page: 1, limit: 20, total: 1 } });
  });

  it('answers 400 problem details when limit is above 100', async () => {
    const app = await startApp(true);

    const response = await request(app, '/api/v1/items?limit=101');

    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    await expect(response.json()).resolves.toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      instance: '/api/v1/items',
      errors: [{ field: 'limit', message: 'limit must not be greater than 100' }],
    });
  });

  it('refuses an unknown field in the body', async () => {
    const app = await startApp(true);

    const response = await request(app, '/api/v1/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Key', admin: true }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      errors: [{ field: 'admin', message: 'property admin should not exist' }],
    });
  });

  it('answers 404 problem details for an unknown route and for a route outside the prefix', async () => {
    const app = await startApp(true);

    const unknown = await request(app, '/api/v1/unknown?email=jane@example.com');
    const unprefixed = await request(app, '/items');

    expect(unknown.status).toBe(404);
    await expect(unknown.json()).resolves.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      detail: 'Cannot GET /api/v1/unknown',
      instance: '/api/v1/unknown',
    });
    expect(unprefixed.status).toBe(404);
  });

  it('answers a generic 500 without stack trace for an unexpected error', async () => {
    const app = await startApp(false);

    const response = await request(app, '/api/v1/items/broken');

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance: '/api/v1/items/broken',
      code: 'INTERNAL_SERVER_ERROR',
    });
  });

});

describe('API conventions: Swagger (integration)', () => {
  it('serves the Swagger interface on /api/docs when NODE_ENV is development or test', async () => {
    const app = await startApp(true);

    const response = await request(app, '/api/docs');

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toContain('swagger-ui');
  });

  it('does not serve /api/docs otherwise (production or NODE_ENV unset)', async () => {
    const app = await startApp(false);

    const response = await request(app, '/api/docs');

    expect(response.status).toBe(404);
  });

  it('warns at startup that Swagger is served, and not in production', async () => {
    const warn = jest.spyOn(Logger, 'warn');

    await startApp(false);
    expect(warn).not.toHaveBeenCalled();
    await startApp(true);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('/api/docs'), 'Bootstrap');
  });
});
