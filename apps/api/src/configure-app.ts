// HTTP conventions of the API (cahier § 8.6), applied by main.ts and by the integration tests.
import { Logger, RequestMethod } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { ProblemDetailsFilter } from './http/problem-details.filter';
import { createSecurityHeaders, setPermissionsPolicy } from './http/security';
import { createValidationPipe } from './http/validation';

import type { Environment } from './config/environment';
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';

export const API_PREFIX = 'api/v1';
export const DOCS_PATH = 'api/docs';

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder().setTitle('Lootopia API').setVersion('1').build();
  return SwaggerModule.createDocument(app, config);
}

export function configureApp(app: INestApplication, environment: Environment): void {
  // Registered first, so that every response carries them, errors and 404 included (cahier § 8.3).
  app.use(createSecurityHeaders(environment), setPermissionsPolicy);
  // Only the PWA origin is echoed back: any other origin gets no Access-Control-Allow-Origin,
  // so the browser refuses to give it the response (cahier § 8.3, A01).
  app.enableCors({ origin: [environment.pwaOrigin] });
  // The health route stays outside the version prefix, at /health, for the supervision (cahier § 8.6, § 8.9).
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'health', method: RequestMethod.GET }] });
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
