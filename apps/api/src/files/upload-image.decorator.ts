// Decorator of a route that receives one image in multipart/form-data (field `file` by default),
// for example `PUT /me/avatar`. The route then gives `@UploadedFile()` to FileStorageService.storeImage.
import {
  applyDecorators,
  BadRequestException,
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

import { VALIDATION_FAILED } from '../http/validation';

import { DECODE_TIMEOUT_SECONDS, invalidImage, MAX_IMAGE_BYTES, UPLOADS_BUSY_CODE } from './image';

import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import type { Observable } from 'rxjs';

// One file of 5 MB at most; the other fields of the form (an answer text with its photo, for example)
// are limited like a JSON body (100 kB, see docs/api.md), so that they cannot fill the memory either.
const UPLOAD_LIMITS = { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 20, fieldSize: 100 * 1024 };

export interface UploadImageOptions {
  // Multipart field of the file, `file` by default.
  fieldName?: string;
  // Number of text fields accepted beside the file (20 by default); 0 for a route that takes the file only,
  // such as PUT /me/avatar: any other field is then refused (400 VALIDATION_FAILED), not ignored.
  fields?: number;
}

// The multer error kept as the cause of a Nest HTTP error, by its code.
function hasMulterCode(error: unknown, code: string): boolean {
  const cause: unknown = error instanceof Error ? error.cause : undefined;
  return typeof cause === 'object' && cause !== null && (cause as { code?: unknown }).code === code;
}

// True for the 400 of multer past the number of text fields.
export function isTooManyFields(error: unknown): boolean {
  return error instanceof BadRequestException && hasMulterCode(error, 'LIMIT_FIELD_COUNT');
}

function fieldsRefused(): BadRequestException {
  return new BadRequestException({
    code: VALIDATION_FAILED,
    detail: 'The request contains invalid fields.',
    errors: [{ field: 'file', message: 'only the file field is accepted' }],
  });
}

// True for the 413 of multer past the file size limit, read from the multer error kept as its cause:
// a 413 thrown later by the route handler keeps its own meaning.
export function isFileTooLarge(error: unknown): boolean {
  return error instanceof PayloadTooLargeException && hasMulterCode(error, 'LIMIT_FILE_SIZE');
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

// The multer errors told in the words of the API contract; any other error as it is.
function replacedError(error: unknown): unknown {
  if (isFileTooLarge(error)) {
    return invalidImage();
  }
  return isTooManyFields(error) ? fieldsRefused() : error;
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
        return throwError(() => replacedError(error));
      }),
    );
  }
}

export function UploadImage({
  fieldName = 'file',
  fields = UPLOAD_LIMITS.fields,
}: UploadImageOptions = {}): MethodDecorator & ClassDecorator {
  const limits = { ...UPLOAD_LIMITS, fields };
  return applyDecorators(
    // Listed first, so that it wraps the multer interceptor and sees its error.
    UseInterceptors(UploadErrorsInterceptor, FileInterceptor(fieldName, { limits })),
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
