// HTTP conventions of the API (cahier § 8.6), applied by main.ts and by the integration tests.
import { Logger, NotFoundException, RequestMethod } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { ProblemDetailsFilter } from './http/problem-details.filter';
import { createSecurityHeaders, setPermissionsPolicy } from './http/security';
import { createValidationPipe } from './http/validation';

import type { Environment } from './config/environment';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { OpenAPIObject } from '@nestjs/swagger';

export const API_PREFIX = 'api/v1';
export const DOCS_PATH = 'api/docs';
const RATE_LIMIT_HEADERS = [
  'Retry-After',
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-RateLimit-Reset',
];

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  // The refresh cookie, read by /auth/refresh only (cahier § 8.3).
  const config = new DocumentBuilder()
    .setTitle('Lootopia API')
    .setVersion('1')
    .addCookieAuth(
      'refresh_token',
      { type: 'apiKey', in: 'cookie', name: 'refresh_token' },
      'refresh_token',
    )
    .build();
  return SwaggerModule.createDocument(app, config);
}

export const ROUTE_NOT_FOUND_DETAIL = 'The requested route does not exist.';

// Nest's HttpServer contract: at init(), after every route, the core calls setNotFoundHandler once,
// then setErrorHandler, which receives the errors passed to next(). Nest's own handler covers only
// the global prefix and the excluded routes (any other unknown route got Express's HTML page) and
// its detail, "Cannot GET <url>", repeats the request. Ours, at the root, sends every unknown route
// to the global filter: 404 problem+json with a fixed detail. Not a catch-all controller: the
// global guards (authentication) would answer 401 before the 404.
function answerUnknownRoutesEverywhere(app: INestApplication): void {
  const adapter = app.getHttpAdapter();
  adapter.setNotFoundHandler = (): unknown =>
    adapter.use((_request: unknown, _response: unknown, next: (error: unknown) => void) => {
      next(new NotFoundException(ROUTE_NOT_FOUND_DETAIL));
    });
}

export function configureApp(app: INestApplication, environment: Environment): void {
  // Registered first, so that every response carries them, errors and 404 included (cahier § 8.3).
  app.use(createSecurityHeaders(environment), setPermissionsPolicy);
  // Only the PWA origin is echoed back: any other origin gets no Access-Control-Allow-Origin,
  // so the browser refuses to give it the response (cahier § 8.3, A01).
  // The PWA may read the rate limit headers of a 429.
  app.enableCors({ origin: [environment.pwaOrigin], exposedHeaders: RATE_LIMIT_HEADERS });
  // Behind Caddy, the client IP address (used by the rate limit) comes from X-Forwarded-For.
  if (environment.trustedProxyHops > 0) {
    // The API always runs on Express (@nestjs/platform-express).
    (app as NestExpressApplication).set('trust proxy', environment.trustedProxyHops);
  }
  // The health route stays outside the version prefix, at /health, for the supervision (cahier § 8.6, § 8.9).
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'health', method: RequestMethod.GET }] });
  answerUnknownRoutesEverywhere(app);
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter(app.get(HttpAdapterHost)));
  // Fail closed: without NODE_ENV=development or test (unset included), /api/docs is not served.
  if (!environment.isApiDocumentationServed) {
    return;
  }
  // Makes the cost (the document is built at startup) and the exposure of /api/docs visible.
  Logger.warn(`Swagger UI served on /${DOCS_PATH} (NODE_ENV=development or test).`, 'Bootstrap');
  SwaggerModule.setup(DOCS_PATH, app, buildOpenApiDocument(app));
}
