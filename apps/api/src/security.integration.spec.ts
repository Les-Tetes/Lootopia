// Integration test of the API hardening (cahier § 8.3): security headers, CORS, global rate limit
// and startup validation, on a real server. No database needed.
import { afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { Controller, Get, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';

import {
  createTestEnvironment,
  TEST_MAP_TILE_ORIGIN,
  TEST_PWA_ORIGIN,
} from './config/testing/test-environment';
import { configureApp } from './configure-app';

import type { Environment } from './config/environment';
import type { INestApplication } from '@nestjs/common';

const FOREIGN_ORIGIN = 'https://evil.example';

@Controller('pings')
class PingsController {
  @Get()
  public ping(): { pong: boolean } {
    return { pong: true };
  }

  @Get('other')
  public other(): { pong: boolean } {
    return { pong: true };
  }
}

const startedApps: INestApplication[] = [];
// Imported once @nestjs/common is loaded: @nestjs/throttler is a CommonJS package that requires the
// ES module @nestjs/common, which Jest refuses while it links the test's imports. Loading it may take
// a while on a cold cache: beforeAll waits for it with a longer timeout than a test.
const rateLimitModule = import('./http/rate-limit.module.js');

beforeAll(async () => {
  await rateLimitModule;
}, 30_000);

async function startApp(overrides: Partial<Environment> = {}): Promise<INestApplication> {
  const environment = createTestEnvironment(overrides);
  const { RateLimitModule } = await rateLimitModule;
  @Module({
    imports: [RateLimitModule.forRoot(environment.rateLimit)],
    controllers: [PingsController],
  })
  class PingsModule {}
  const moduleReference = await Test.createTestingModule({ imports: [PingsModule] }).compile();
  const app = moduleReference.createNestApplication();
  app.useLogger(false);
  configureApp(app, environment);
  await app.listen(0, '127.0.0.1');
  startedApps.push(app);
  return app;
}

async function request(app: INestApplication, path: string, init?: RequestInit): Promise<Response> {
  return await fetch(`${await app.getUrl()}${path}`, init);
}

afterEach(async () => {
  await Promise.all(
    startedApps.splice(0).map(async (app) => {
      await app.close();
    }),
  );
});

describe('Security headers (integration)', () => {
  it.each([
    ['a route', '/api/v1/pings', 200],
    ['an unknown route', '/api/v1/unknown', 404],
  ])('sets every security header on %s', async (_case, path, status) => {
    const app = await startApp();

    const response = await request(app, path);

    expect(response.status).toBe(status);
    expect(response.headers.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('permissions-policy')).toBe('geolocation=(self)');
    expect(response.headers.get('x-powered-by')).toBeNull();
  });

  it('sends a CSP that allows only the API itself and the map tile provider', async () => {
    const app = await startApp();

    const response = await request(app, '/api/v1/pings');

    expect(response.headers.get('content-security-policy')).toBe(
      [
        "default-src 'self'",
        "base-uri 'self'",
        "font-src 'self' data:",
        "form-action 'self'",
        "frame-ancestors 'self'",
        `img-src 'self' data: blob: ${TEST_MAP_TILE_ORIGIN}`,
        "object-src 'none'",
        "script-src 'self'",
        "script-src-attr 'none'",
        "style-src 'self'",
        'upgrade-insecure-requests',
        `connect-src 'self' ${TEST_MAP_TILE_ORIGIN}`,
      ].join(';'),
    );
  });

  it('does not upgrade requests to https when Swagger UI is served over http (development)', async () => {
    const app = await startApp({ isApiDocumentationServed: true });

    const response = await request(app, '/api/v1/pings');

    expect(response.headers.get('content-security-policy')).not.toContain(
      'upgrade-insecure-requests',
    );
  });
});

describe('Security headers: Swagger UI, 429 and preflight (integration)', () => {
  it('allows the inline styles of Swagger UI only when it is served', async () => {
    const app = await startApp({ isApiDocumentationServed: true });

    const response = await request(app, '/api/v1/pings');

    expect(response.headers.get('content-security-policy')).toContain(
      "style-src 'self' 'unsafe-inline';",
    );
  });

  it('sets the security headers on a 429 and on a CORS preflight', async () => {
    const app = await startApp({ rateLimit: { limit: 1, windowMs: 60_000 } });

    await request(app, '/api/v1/pings');
    const limited = await request(app, '/api/v1/pings');
    const preflight = await request(app, '/api/v1/pings', {
      method: 'OPTIONS',
      headers: { Origin: TEST_PWA_ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });

    expect([limited.status, preflight.status]).toEqual([429, 204]);
    expect(limited.headers.get('strict-transport-security')).not.toBeNull();
    expect(limited.headers.get('content-security-policy')).not.toBeNull();
    expect(limited.headers.get('permissions-policy')).toBe('geolocation=(self)');
    expect(preflight.headers.get('strict-transport-security')).not.toBeNull();
    expect(preflight.headers.get('content-security-policy')).not.toBeNull();
    expect(preflight.headers.get('permissions-policy')).toBe('geolocation=(self)');
  });

  it('puts the configured map tile provider in the CSP', async () => {
    const app = await startApp({ mapTileOrigin: 'https://tiles.example' });

    const response = await request(app, '/api/v1/pings');

    expect(response.headers.get('content-security-policy')).toContain(
      "img-src 'self' data: blob: https://tiles.example;",
    );
  });
});

describe('CORS (integration)', () => {
  it('allows the PWA origin', async () => {
    const app = await startApp();

    const response = await request(app, '/api/v1/pings', {
      method: 'OPTIONS',
      headers: { Origin: TEST_PWA_ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(TEST_PWA_ORIGIN);
  });

  it('lets the PWA read the rate limit headers', async () => {
    const app = await startApp();

    const response = await request(app, '/api/v1/pings', { headers: { Origin: TEST_PWA_ORIGIN } });

    expect(response.headers.get('access-control-expose-headers')).toBe(
      'Retry-After,X-RateLimit-Limit,X-RateLimit-Remaining,X-RateLimit-Reset',
    );
  });

  it('refuses a foreign origin, on a preflight and on a simple request', async () => {
    const app = await startApp();

    const preflight = await request(app, '/api/v1/pings', {
      method: 'OPTIONS',
      headers: { Origin: FOREIGN_ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });
    const simple = await request(app, '/api/v1/pings', { headers: { Origin: FOREIGN_ORIGIN } });

    expect(preflight.headers.get('access-control-allow-origin')).toBeNull();
    expect(simple.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('Global rate limit (integration)', () => {
  it('answers 429 problem details beyond the limit', async () => {
    const app = await startApp({ rateLimit: { limit: 2, windowMs: 60_000 } });

    const first = await request(app, '/api/v1/pings');
    const second = await request(app, '/api/v1/pings');
    const third = await request(app, '/api/v1/pings');

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(third.status).toBe(429);
    expect(third.headers.get('content-type')).toContain('application/problem+json');
    expect(third.headers.get('retry-after')).toMatch(/^\d+$/u);
    await expect(third.json()).resolves.toEqual({
      type: 'about:blank',
      title: 'Too Many Requests',
      status: 429,
      detail: 'Too many requests: try again later.',
      instance: '/api/v1/pings',
      code: 'TOO_MANY_REQUESTS',
    });
  });
});

describe('Global rate limit: one counter per client (integration)', () => {
  it('counts the requests of a client across all routes', async () => {
    const app = await startApp({ rateLimit: { limit: 1, windowMs: 60_000 } });

    const first = await request(app, '/api/v1/pings');
    const second = await request(app, '/api/v1/pings/other');

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });

  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    const app = await startApp({ rateLimit: { limit: 1, windowMs: 60_000 } });

    await request(app, '/api/v1/pings', { headers: { 'X-Forwarded-For': '203.0.113.1' } });
    const spoofed = await request(app, '/api/v1/pings', {
      headers: { 'X-Forwarded-For': '203.0.113.2' },
    });

    expect(spoofed.status).toBe(429);
  });

  it('counts each client behind a trusted proxy separately', async () => {
    const app = await startApp({ rateLimit: { limit: 1, windowMs: 60_000 }, trustedProxyHops: 1 });

    const first = await request(app, '/api/v1/pings', {
      headers: { 'X-Forwarded-For': '203.0.113.1' },
    });
    const other = await request(app, '/api/v1/pings', {
      headers: { 'X-Forwarded-For': '203.0.113.2' },
    });
    const again = await request(app, '/api/v1/pings', {
      headers: { 'X-Forwarded-For': '203.0.113.1' },
    });

    expect([first.status, other.status, again.status]).toEqual([200, 200, 429]);
  });
});

describe('Startup (integration)', () => {
  const savedEnvironment = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnvironment };
    process.exitCode = undefined;
    jest.restoreAllMocks();
  });

  it('refuses to start when a required variable is missing', async () => {
    process.env = {
      DATABASE_URL: 'postgresql://user@127.0.0.1:1/unused',
      MAP_TILE_ORIGIN: TEST_MAP_TILE_ORIGIN,
    };
    const create = jest.spyOn(NestFactory, 'create');
    const error = jest.spyOn(Logger, 'error').mockReturnValue();

    await import('./main.js');
    await new Promise((resolve) => {
      setImmediate(resolve);
    });

    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('PWA_ORIGIN is missing'),
      expect.any(String),
      'Bootstrap',
    );
    expect(create).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });
});
