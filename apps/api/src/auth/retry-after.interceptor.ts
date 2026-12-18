import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { catchError, throwError } from 'rxjs';

import { LoginBlockedException } from './login-throttle';

import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { Observable } from 'rxjs';

export const AUTH_BUSY_CODE = 'AUTH_BUSY';
// About the time the queue of hashes takes to drain.
export const AUTH_BUSY_RETRY_AFTER_SECONDS = 5;

// The part of the HTTP response used here (an Express response).
interface HeaderWriter {
  setHeader: (name: string, value: string) => void;
}

function isAuthBusy(error: unknown): boolean {
  return (
    error instanceof ServiceUnavailableException &&
    (error.getResponse() as { code?: unknown }).code === AUTH_BUSY_CODE
  );
}

function retryAfterSeconds(error: unknown): number | undefined {
  if (error instanceof LoginBlockedException) {
    return error.retryAfterSeconds;
  }
  return isAuthBusy(error) ? AUTH_BUSY_RETRY_AFTER_SECONDS : undefined;
}

// Adds `Retry-After` to the 503 AUTH_BUSY and to the 429 LOGIN_BLOCKED, so that clients wait instead of
// sending the request again at once.
@Injectable()
export class RetryAfterInterceptor implements NestInterceptor {
  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        const seconds = retryAfterSeconds(error);
        if (seconds !== undefined) {
          context
            .switchToHttp()
            .getResponse<HeaderWriter>()
            .setHeader('Retry-After', String(seconds));
        }
        return throwError(() => error);
      }),
    );
  }
}
