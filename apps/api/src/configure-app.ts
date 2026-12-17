// HTTP conventions of the API (cahier § 8.6), applied by main.ts and by the integration tests.
import { Logger, RequestMethod } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { ProblemDetailsFilter } from './http/problem-details.filter';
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

// Nest mounts its "route not found" handler on the global prefix only (and on the excluded routes):
// elsewhere, an unknown route would get Express's HTML page. Asking for the handler at the root
// sends every unknown route, prefixed or not, through the global filter (problem+json).
function answerUnknownRoutesEverywhere(app: INestApplication): void {
  const adapter = app.getHttpAdapter();
  const mountNotFoundHandler = adapter.setNotFoundHandler?.bind(adapter);
  adapter.setNotFoundHandler = (handler: () => void): unknown =>
    mountNotFoundHandler?.(handler, '');
}

export function configureApp(app: INestApplication, environment: Environment): void {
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
