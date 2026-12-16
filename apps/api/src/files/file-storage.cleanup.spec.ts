// A partial file that cannot be removed after a failed write: the disk calls are replaced, so that
// the removal fails the same way on every system (a file held by another process, for example).
import * as actualFs from 'node:fs/promises';

import { describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import sharp from 'sharp';

const diskFull = Object.assign(new Error('no space left on device'), { code: 'ENOSPC' });
const fileInUse = Object.assign(new Error('resource busy or locked'), { code: 'EBUSY' });

const handle = {
  writeFile: async (): Promise<void> => {
    await Promise.reject(diskFull);
  },
  sync: async (): Promise<void> => {
    await Promise.resolve();
  },
  close: async (): Promise<void> => {
    await Promise.resolve();
  },
};

jest.unstable_mockModule('node:fs/promises', () => ({
  ...actualFs,
  mkdir: async (): Promise<void> => {
    await Promise.resolve();
  },
  open: async (): Promise<typeof handle> => {
    await Promise.resolve();
    return handle;
  },
  rm: async (): Promise<void> => {
    await Promise.reject(fileInUse);
  },
}));

describe('FileStorageService.storeImage when the partial file cannot be removed', () => {
  it('logs the file by its id and still reports the write error', async () => {
    const { FileStorageService } = await import('./file-storage.service.js');
    const warn = jest.spyOn(Logger.prototype, 'warn').mockReturnValue();
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#27ae60' } })
      .png()
      .toBuffer();
    const storage = new FileStorageService('unused-directory');

    await expect(storage.storeImage({ buffer: png, mimetype: 'image/png' })).rejects.toBe(diskFull);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(
      /^Partial file [\da-f-]{36}\.png could not be removed \(EBUSY\)\.$/u,
    );
  });
});
