import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { catchError, throwError } from 'rxjs';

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

// Adds `Retry-After` to the 503 AUTH_BUSY, so that clients wait instead of sending the request again at once.
@Injectable()
export class AuthBusyInterceptor implements NestInterceptor {
  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (isAuthBusy(error)) {
          context
            .switchToHttp()
            .getResponse<HeaderWriter>()
            .setHeader('Retry-After', String(AUTH_BUSY_RETRY_AFTER_SECONDS));
        }
        return throwError(() => error);
      }),
    );
  }
}
