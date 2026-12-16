// Writes dist/openapi.json at build time (`npm run build`, cahier § 8.6), without starting the server.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { buildOpenApiDocument, configureApp } from './configure-app';

// The database is never contacted: the URL only has to be valid.
const environment = {
  port: 0,
  databaseUrl: 'postgresql://openapi@localhost:5432/openapi',
  isProduction: true,
};

async function writeOpenApiDocument(): Promise<void> {
  // The Nest start-up logs would only clutter the build output.
  Logger.overrideLogger(false);
  const app = await NestFactory.create(AppModule.forRoot(environment));
  try {
    configureApp(app, environment);
    // Run by `npm run build` from apps/api.
    const outputFile = path.join(process.cwd(), 'dist', 'openapi.json');
    await writeFile(outputFile, `${JSON.stringify(buildOpenApiDocument(app), undefined, 2)}\n`);
  } finally {
    await app.close();
  }
}

void writeOpenApiDocument().catch((error: unknown) => {
  process.stderr.write(`OpenAPI generation failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
