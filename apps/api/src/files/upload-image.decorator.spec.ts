import { describe, expect, it } from '@jest/globals';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { firstValueFrom, throwError } from 'rxjs';

import { INVALID_IMAGE_CODE } from './image';
import { ImageTooLargeInterceptor, isFileTooLarge } from './upload-image.decorator';

import type { CallHandler, ExecutionContext } from '@nestjs/common';

// The 413 that @nestjs/platform-express makes from the multer error past the file size limit.
function multerFileTooLarge(): PayloadTooLargeException {
  return new PayloadTooLargeException('File too large', { cause: Object.assign(new Error('File too large'), { code: 'LIMIT_FILE_SIZE' }) });
}

// The error the interceptor lets out when the handler fails with `error`.
async function intercept(error: unknown): Promise<unknown> {
  const next: CallHandler = { handle: () => throwError(() => error) };
  try {
    return await firstValueFrom(new ImageTooLargeInterceptor().intercept({} as ExecutionContext, next));
  } catch (error_: unknown) {
    return error_;
  }
}

describe('isFileTooLarge', () => {
  it('recognizes the 413 of multer past the file size limit', () => {
    expect(isFileTooLarge(multerFileTooLarge())).toBe(true);
  });

  it.each<[string, unknown]>([
    ['a 413 thrown by the route handler', new PayloadTooLargeException('Quota exceeded')],
    ['a 413 with another multer cause', new PayloadTooLargeException('x', { cause: { code: 'LIMIT_FIELD_VALUE' } })],
    ['another error', new BadRequestException()],
  ])('ignores %s', (_case, error) => {
    expect(isFileTooLarge(error)).toBe(false);
  });
});

describe('ImageTooLargeInterceptor', () => {
  it('turns the 413 of multer into the 400 that recalls the accepted formats and size', async () => {
    await expect(intercept(multerFileTooLarge())).resolves.toMatchObject({ response: { code: INVALID_IMAGE_CODE } });
  });

  it('lets a 413 thrown by the route handler through unchanged', async () => {
    const error = new PayloadTooLargeException('Quota exceeded');

    await expect(intercept(error)).resolves.toBe(error);
  });
});
