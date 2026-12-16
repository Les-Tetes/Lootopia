// Decorator of a route that receives one image in multipart/form-data (field `file` by default),
// for example `PUT /me/avatar`. The route then gives `@UploadedFile()` to FileStorageService.storeImage.
import {
  applyDecorators,
  Injectable,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { catchError, throwError } from 'rxjs';

import { DECODE_TIMEOUT_SECONDS, invalidImage, MAX_IMAGE_BYTES, UPLOADS_BUSY_CODE } from './image';

import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { Observable } from 'rxjs';

// One file of 5 MB at most; the other fields of the form (an answer text with its photo, for example)
// are limited like a JSON body (100 kB, see docs/api.md), so that they cannot fill the memory either.
const UPLOAD_LIMITS = { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 20, fieldSize: 100 * 1024 };

// True for the 413 of multer past the file size limit, read from the multer error kept as its cause:
// a 413 thrown later by the route handler keeps its own meaning.
export function isFileTooLarge(error: unknown): boolean {
  if (!(error instanceof PayloadTooLargeException)) {
    return false;
  }
  const cause: unknown = error.cause;
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { code?: unknown }).code === 'LIMIT_FILE_SIZE'
  );
}

// True for the 503 sent when too many images already wait for their decode.
export function isUploadsBusy(error: unknown): boolean {
  if (!(error instanceof ServiceUnavailableException)) {
    return false;
  }
  const response = error.getResponse();
  return (
    typeof response === 'object' && (response as { code?: unknown }).code === UPLOADS_BUSY_CODE
  );
}

// The part of the HTTP response used here (an Express response).
interface HeaderWriter {
  setHeader: (name: string, value: string) => void;
}

// Multer stops reading past 5 MB and answers 413: the contract asks for a 400 that recalls
// the accepted formats and size (cahier § 8.6). The 503 UPLOADS_BUSY gets a Retry-After header,
// so that clients wait (one decode timeout) instead of sending the file again at once.
@Injectable()
export class UploadErrorsInterceptor implements NestInterceptor {
  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (isUploadsBusy(error)) {
          context
            .switchToHttp()
            .getResponse<HeaderWriter>()
            .setHeader('Retry-After', String(DECODE_TIMEOUT_SECONDS));
        }
        return throwError(() => (isFileTooLarge(error) ? invalidImage() : error));
      }),
    );
  }
}

export function UploadImage(fieldName = 'file'): MethodDecorator & ClassDecorator {
  return applyDecorators(
    // Listed first, so that it wraps the multer interceptor and sees its error.
    UseInterceptors(UploadErrorsInterceptor, FileInterceptor(fieldName, { limits: UPLOAD_LIMITS })),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: [fieldName],
        properties: { [fieldName]: { type: 'string', format: 'binary' } },
      },
    }),
    ApiBadRequestResponse({ description: 'Not a JPEG, PNG or WebP image, or larger than 5 MB.' }),
    ApiServiceUnavailableResponse({
      description: 'Too many images are being processed (UPLOADS_BUSY), with Retry-After.',
    }),
  );
}
