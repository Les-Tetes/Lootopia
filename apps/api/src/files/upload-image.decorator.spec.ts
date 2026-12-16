import { describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { firstValueFrom, throwError } from 'rxjs';

import { INVALID_IMAGE_CODE, UPLOADS_BUSY_CODE } from './image';
import { isFileTooLarge, isUploadsBusy, UploadErrorsInterceptor } from './upload-image.decorator';

import type { CallHandler, ExecutionContext } from '@nestjs/common';

// The 413 that @nestjs/platform-express makes from the multer error past the file size limit.
function multerFileTooLarge(): PayloadTooLargeException {
  return new PayloadTooLargeException('File too large', {
    cause: Object.assign(new Error('File too large'), { code: 'LIMIT_FILE_SIZE' }),
  });
}

function uploadsBusy(): ServiceUnavailableException {
  return new ServiceUnavailableException({ code: UPLOADS_BUSY_CODE, detail: 'busy' });
}

// The error the interceptor lets out when the handler fails with `error`, and the headers it sets.
async function intercept(error: unknown, setHeader = jest.fn()): Promise<unknown> {
  const next: CallHandler = { handle: () => throwError(() => error) };
  const response = { setHeader };
  const context = {
    switchToHttp: (): object => ({ getResponse: (): object => response }),
  } as unknown as ExecutionContext;
  try {
    return await firstValueFrom(new UploadErrorsInterceptor().intercept(context, next));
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
    [
      'a 413 with another multer cause',
      new PayloadTooLargeException('x', { cause: { code: 'LIMIT_FIELD_VALUE' } }),
    ],
    ['another error', new BadRequestException()],
  ])('ignores %s', (_case, error) => {
    expect(isFileTooLarge(error)).toBe(false);
  });
});

describe('isUploadsBusy', () => {
  it('recognizes the 503 sent when too many images wait', () => {
    expect(isUploadsBusy(uploadsBusy())).toBe(true);
  });

  it.each<[string, unknown]>([
    ['another 503', new ServiceUnavailableException('Database down')],
    ['another error', new BadRequestException({ code: UPLOADS_BUSY_CODE })],
  ])('ignores %s', (_case, error) => {
    expect(isUploadsBusy(error)).toBe(false);
  });
});

describe('UploadErrorsInterceptor', () => {
  it('turns the 413 of multer into the 400 that recalls the accepted formats and size', async () => {
    await expect(intercept(multerFileTooLarge())).resolves.toMatchObject({
      response: { code: INVALID_IMAGE_CODE },
    });
  });

  it('lets a 413 thrown by the route handler through unchanged, without any header', async () => {
    const error = new PayloadTooLargeException('Quota exceeded');
    const setHeader = jest.fn();

    await expect(intercept(error, setHeader)).resolves.toBe(error);
    expect(setHeader).not.toHaveBeenCalled();
  });

  it('lets the 503 UPLOADS_BUSY through with a Retry-After of one decode timeout', async () => {
    const error = uploadsBusy();
    const setHeader = jest.fn();

    await expect(intercept(error, setHeader)).resolves.toBe(error);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '10');
  });
});
