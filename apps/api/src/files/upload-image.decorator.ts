// Decorator of a route that receives one image in multipart/form-data (field `file` by default),
// for example `PUT /me/avatar`. The route then gives `@UploadedFile()` to FileStorageService.storeImage.
import { applyDecorators, Injectable, PayloadTooLargeException, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBadRequestResponse, ApiBody, ApiConsumes } from '@nestjs/swagger';
import { catchError, throwError } from 'rxjs';

import { invalidImage, MAX_IMAGE_BYTES } from './image';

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
  return typeof cause === 'object' && cause !== null && (cause as { code?: unknown }).code === 'LIMIT_FILE_SIZE';
}

// Multer stops reading past 5 MB and answers 413: the contract asks for a 400 that recalls
// the accepted formats and size (cahier § 8.6).
@Injectable()
export class ImageTooLargeInterceptor implements NestInterceptor {
  public intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => throwError(() => (isFileTooLarge(error) ? invalidImage() : error))),
    );
  }
}

export function UploadImage(fieldName = 'file'): MethodDecorator & ClassDecorator {
  return applyDecorators(
    // Listed first, so that it wraps the multer interceptor and sees its error.
    UseInterceptors(ImageTooLargeInterceptor, FileInterceptor(fieldName, { limits: UPLOAD_LIMITS })),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: [fieldName],
        properties: { [fieldName]: { type: 'string', format: 'binary' } },
      },
    }),
    ApiBadRequestResponse({ description: 'Not a JPEG, PNG or WebP image, or larger than 5 MB.' }),
  );
}
