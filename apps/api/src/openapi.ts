// Writes dist/openapi.json at build time (`npm run build`, cahier § 8.6), without starting the server.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { validateEnvironment } from './config/environment';
import { buildOpenApiDocument, configureApp } from './configure-app';

// The database is never contacted: the URL only has to be valid.
const environment = validateEnvironment({ DATABASE_URL: 'postgresql://openapi@localhost:5432/openapi' });

async function writeOpenApiDocument(): Promise<void> {
  // Nest keeps its start-up logs: on a module error it logs the cause, then stops the build.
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
