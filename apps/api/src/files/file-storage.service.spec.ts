import { mkdir, open, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, Logger } from '@nestjs/common';
import sharp from 'sharp';

import { FileStorageService } from './file-storage.service';

const UUID_V4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u;

async function createPng(): Promise<Buffer> {
  return await sharp({ create: { width: 4, height: 4, channels: 3, background: '#27ae60' } })
    .png()
    .toBuffer();
}

// Ignored by git (uploads/), removed after each test.
const DIRECTORY = path.resolve('apps/api/uploads/file-storage-spec');
const UPLOADS = path.join(DIRECTORY, 'uploads');
const KNOWN_ID = '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';
// File modes and symbolic links without privileges exist on Linux (CI, server), not on Windows.
const itOnPosix = process.platform === 'win32' ? it.skip : it;

afterEach(async () => {
  jest.restoreAllMocks();
  await rm(DIRECTORY, { recursive: true, force: true });
});

// The prototype shared by every FileHandle, read from a handle of a temporary file.
interface FileHandleSteps {
  writeFile: (data: Buffer) => Promise<void>;
  sync: () => Promise<void>;
  close: () => Promise<void>;
}

async function fileHandlePrototype(): Promise<FileHandleSteps> {
  await mkdir(DIRECTORY, { recursive: true });
  const handle = await open(path.join(DIRECTORY, 'prototype.tmp'), 'w');
  await handle.close();
  await rm(path.join(DIRECTORY, 'prototype.tmp'));
  return Object.getPrototypeOf(handle) as FileHandleSteps;
}

describe('FileStorageService.storeImage', () => {
  it('saves the re-encoded image under a random UUID and reads it back with its type', async () => {
    // A directory that does not exist yet: it is created on the first upload.
    const storage = new FileStorageService(UPLOADS);

    const id = await storage.storeImage({ buffer: await createPng(), mimetype: 'image/png' });

    expect(id).toMatch(UUID_V4);
    await expect(readdir(UPLOADS)).resolves.toEqual([`${id}.png`]);
    const file = await storage.read(id);
    expect(file?.contentType).toBe('image/png');
    await expect(sharp(file?.content).metadata()).resolves.toMatchObject({
      format: 'png',
      width: 4,
    });
  });

  itOnPosix(
    'makes the directory of the files reachable by the account of the API only',
    async () => {
      const storage = new FileStorageService(UPLOADS);

      await storage.storeImage({ buffer: await createPng(), mimetype: 'image/png' });

      const directory = await stat(UPLOADS);
      expect(directory.mode & 0o777).toBe(0o700);
    },
  );

  it('gives a different id to each upload of the same image', async () => {
    const storage = new FileStorageService(DIRECTORY);
    const png = await createPng();

    const first = await storage.storeImage({ buffer: png, mimetype: 'image/png' });
    const second = await storage.storeImage({ buffer: png, mimetype: 'image/png' });

    expect(first).not.toBe(second);
  });

  it('answers 400 when the request has no file', async () => {
    const storage = new FileStorageService(DIRECTORY);

    await expect(storage.storeImage(undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('saves nothing when the image is refused', async () => {
    const storage = new FileStorageService(UPLOADS);

    await expect(
      storage.storeImage({ buffer: Buffer.from('text'), mimetype: 'image/png' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(readdir(UPLOADS)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

const diskFull = Object.assign(new Error('no space left on device'), { code: 'ENOSPC' });

// The upload fails with the error of the write, and leaves no file behind.
async function expectDiskFullWithoutFile(): Promise<void> {
  const storage = new FileStorageService(UPLOADS);

  await expect(
    storage.storeImage({ buffer: await createPng(), mimetype: 'image/png' }),
  ).rejects.toBe(diskFull);
  await expect(readdir(UPLOADS)).resolves.toEqual([]);
}

describe('FileStorageService.storeImage on a disk error', () => {
  it('removes the partial file and rethrows when the write fails', async () => {
    jest.spyOn(await fileHandlePrototype(), 'writeFile').mockRejectedValueOnce(diskFull);

    await expectDiskFullWithoutFile();
  });

  it('reports the write error, not the one of closing the file, and still removes the file', async () => {
    // `close` is a property of each handle, not of the prototype: the failed write replaces it on its handle.
    jest.spyOn(await fileHandlePrototype(), 'writeFile').mockImplementationOnce(async function (
      this: FileHandleSteps,
    ) {
      await this.close();
      this.close = async (): Promise<void> => {
        await Promise.reject(new Error('close failed'));
      };
      throw diskFull;
    });

    await expectDiskFullWithoutFile();
  });

  it('flushes the file to the disk before returning its id', async () => {
    const sync = jest.spyOn(await fileHandlePrototype(), 'sync');
    const storage = new FileStorageService(UPLOADS);

    await storage.storeImage({ buffer: await createPng(), mimetype: 'image/png' });

    expect(sync).toHaveBeenCalledTimes(1);
  });
});

describe('FileStorageService.read', () => {
  it('returns undefined for an unknown id', async () => {
    const storage = new FileStorageService(DIRECTORY);

    await expect(storage.read(KNOWN_ID)).resolves.toBeUndefined();
  });

  it.each(['../secret', '..%2Fsecret', 'not-a-uuid', '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00.png'])(
    'returns undefined for the malformed id %j without reading the disk',
    async (id) => {
      await mkdir(DIRECTORY, { recursive: true });
      await writeFile(path.join(DIRECTORY, 'secret.png'), 'private');
      const storage = new FileStorageService(UPLOADS);

      await expect(storage.read(id)).resolves.toBeUndefined();
    },
  );

  itOnPosix('does not follow a symbolic link put in the directory', async () => {
    await mkdir(DIRECTORY, { recursive: true });
    await writeFile(path.join(DIRECTORY, 'secret.txt'), 'private');
    await symlink(path.join(DIRECTORY, 'secret.txt'), path.join(DIRECTORY, `${KNOWN_ID}.png`));
    const storage = new FileStorageService(DIRECTORY);

    await expect(storage.read(KNOWN_ID)).resolves.toBeUndefined();
  });

  it('rethrows a disk error other than a missing file', async () => {
    // A directory in place of the file: reading it fails with EISDIR, not ENOENT.
    await mkdir(path.join(DIRECTORY, '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00.jpeg'), {
      recursive: true,
    });
    const storage = new FileStorageService(DIRECTORY);

    await expect(storage.read(KNOWN_ID)).rejects.toMatchObject({ code: 'EISDIR' });
  });
});

describe('FileStorageService.remove', () => {
  it('remove_storedFile_deletesIt', async () => {
    const storage = new FileStorageService(UPLOADS);
    const id = await storage.storeImage({ buffer: await createPng(), mimetype: 'image/png' });

    await storage.remove(id);

    await expect(readdir(UPLOADS)).resolves.toEqual([]);
  });

  it.each(['../secret.png', 'not-a-uuid'])('remove_malformedId %j_touchesNothing', async (id) => {
    await mkdir(DIRECTORY, { recursive: true });
    await writeFile(path.join(DIRECTORY, 'secret.png'), 'private');
    const storage = new FileStorageService(UPLOADS);

    await storage.remove(id);

    await expect(readdir(DIRECTORY)).resolves.toEqual(['secret.png']);
  });

  it('remove_unknownId_resolves', async () => {
    const storage = new FileStorageService(UPLOADS);

    await expect(storage.remove(KNOWN_ID)).resolves.toBeUndefined();
  });

  it('remove_diskError_logsTheIdWithoutThrowing', async () => {
    // A directory in place of the file: it cannot be removed as a file.
    await mkdir(path.join(DIRECTORY, `${KNOWN_ID}.png`), { recursive: true });
    const storage = new FileStorageService(DIRECTORY);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockReturnValue();

    await expect(storage.remove(KNOWN_ID)).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`${KNOWN_ID}.png could not be removed`),
    );
  });
});
