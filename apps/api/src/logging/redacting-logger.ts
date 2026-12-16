// Logger of the application: Nest's console logger, with every message, structured parameter and stack trace passed
// through redactSensitiveText, Nest's own messages included (for example an error while the modules start).
import { inspect } from 'node:util';

import { ConsoleLogger } from '@nestjs/common';

import { redactSensitiveText } from './redact';

import type { LogLevel } from '@nestjs/common';

export class RedactingLogger extends ConsoleLogger {
  protected override stringifyMessage(message: unknown, logLevel: LogLevel): string {
    const resolved = this.resolveMessage(message);
    const text = typeof resolved === 'string' ? resolved : inspect(resolved, this.inspectOptions);
    return this.colorize(redactSensitiveText(text), logLevel);
  }

  // Objects passed after the message, as in `logger.log('Login blocked', { email })`.
  protected override stringifyParams(parameters: Record<string, unknown>): string {
    return redactSensitiveText(super.stringifyParams(parameters));
  }

  // The context may hold a value too: `Logger.warn('Login blocked', email)` takes the e-mail as the context.
  protected override formatContext(context: string): string {
    return super.formatContext(redactSensitiveText(context));
  }

  // The JSON mode (`json: true`) would print the message and its parameters without passing them through the
  // redaction: it is refused rather than silently unsafe.
  protected override printAsJson(): void {
    throw new Error('RedactingLogger prints text only: its JSON mode would not redact the logs.');
  }

  // Nest calls it with no stack when an error is logged without one.
  protected override printStackTrace(stack: string | undefined): void {
    if (stack !== undefined) {
      super.printStackTrace(redactSensitiveText(stack));
    }
  }
}
