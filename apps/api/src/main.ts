import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { validateEnvironment } from './config/environment';
import { configureApp } from './configure-app';
import { RedactingLogger } from './logging/redacting-logger';

// Every log line, Nest's own included, without password, token or e-mail address in clear (cahier § 8.3).
Logger.overrideLogger(new RedactingLogger());

async function bootstrap(): Promise<void> {
  // Throws before anything starts when the configuration is missing or invalid.
  const environment = validateEnvironment(process.env);

  const app = await NestFactory.create(AppModule.forRoot(environment));
  configureApp(app, environment);
  app.enableShutdownHooks();

  try {
    await app.listen(environment.port);
  } catch (error: unknown) {
    // Stops what already started (job queue workers, connection pools): otherwise the process would keep
    // running jobs without an HTTP server.
    await app.close();
    throw error;
  }
  Logger.log(`API listening on port ${String(environment.port)}`, 'Bootstrap');
}

async function main(): Promise<void> {
  try {
    await bootstrap();
  } catch (error: unknown) {
    // The stack helps with unexpected errors; configuration errors read well from the message.
    if (error instanceof Error) {
      Logger.error(error.message, error.stack, 'Bootstrap');
    } else {
      Logger.error(String(error), 'Bootstrap');
    }
    process.exitCode = 1;
  }
}

void main();
