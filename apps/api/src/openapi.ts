// Writes dist/openapi.json at build time (`npm run build`, cahier § 8.6), without starting the server.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { buildOpenApiDocument, configureApp } from './configure-app';

import type { Environment } from './config/environment';

// The database and the files directory are never used and no request is served: the values only
// have to be valid.
const environment: Environment = {
  port: 0,
  databaseUrl: 'postgresql://openapi@localhost:5432/openapi',
  isApiDocumentationServed: false,
  pwaOrigin: 'http://localhost',
  mapTileOrigin: 'http://localhost',
  rateLimit: { limit: 1, windowMs: 1000 },
  trustedProxyHops: 0,
  filesDirectory: 'unused',
  // Never signs a token here: only the length is checked.
  jwtSecret: 'unused-openapi-generation-placeholder',
  isRefreshCookieSecure: false,
  mail: { host: 'localhost', port: 1025, secure: false, from: 'openapi@localhost' },
};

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
  process.stderr.write(
    `OpenAPI generation failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
