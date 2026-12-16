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

export function configureApp(app: INestApplication, environment: Environment): void {
  // The health route stays outside the version prefix, at /api/health, for the supervision.
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'api/health', method: RequestMethod.GET }] });
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter(app.get(HttpAdapterHost)));
  if (environment.isProduction) {
    return;
  }
  // Makes the cost (the document is built at startup) and the exposure of /api/docs visible.
  Logger.warn(`Swagger UI served on /${DOCS_PATH}: set NODE_ENV=production to disable it.`, 'Bootstrap');
  SwaggerModule.setup(DOCS_PATH, app, buildOpenApiDocument(app));
}
