// Logger of the application: Nest's console logger, with every message and stack trace passed through
// redactSensitiveText, Nest's own messages included (for example an error while the modules start).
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

  // Nest calls it with no stack when an error is logged without one.
  protected override printStackTrace(stack: string | undefined): void {
    if (stack !== undefined) {
      super.printStackTrace(redactSensitiveText(stack));
    }
  }
}
