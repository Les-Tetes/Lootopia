import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { validateEnvironment } from './config/environment';
import { configureApp } from './configure-app';
import { redactSensitiveText } from './logging/redact';

async function bootstrap(): Promise<void> {
  // Throws before anything starts when the configuration is missing or invalid.
  const environment = validateEnvironment(process.env);

  const app = await NestFactory.create(AppModule.forRoot(environment));
  configureApp(app, environment);
  app.enableShutdownHooks();

  await app.listen(environment.port);
  Logger.log(`API listening on port ${String(environment.port)}`, 'Bootstrap');
}

async function main(): Promise<void> {
  try {
    await bootstrap();
  } catch (error: unknown) {
    // The stack helps with unexpected errors; configuration errors read well from the message.
    // Both are redacted: a driver error may quote a password or an e-mail address.
    if (error instanceof Error) {
      Logger.error(
        redactSensitiveText(error.message),
        error.stack === undefined ? undefined : redactSensitiveText(error.stack),
        'Bootstrap',
      );
    } else {
      Logger.error(redactSensitiveText(String(error)), 'Bootstrap');
    }
    process.exitCode = 1;
  }
}

void main();
