// Integration test of the file upload and of GET /files/{id} on a real server.
// No database needed: the upload route below only uses FileStorageService.
import { rm } from 'node:fs/promises';
import path from 'node:path';

import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Controller, Module, Post, UploadedFile } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';

import { createTestEnvironment } from '../config/testing/test-environment';
import { configureApp } from '../configure-app';

import { FileStorageService } from './file-storage.service';
import { FilesModule } from './files.module';
import { MAX_IMAGE_BYTES } from './image';
import { UploadImage } from './upload-image.decorator';

import type { FileAccessPolicy } from './file-access-policy';
import type { UploadedImage } from './image';
import type { DynamicModule, INestApplication, Type } from '@nestjs/common';

const INVALID_IMAGE = {
  status: 400,
  code: 'INVALID_IMAGE',
  detail: 'The file must be a JPEG, PNG or WebP image of 5 MB at most.',
};
const NOT_FOUND = {
  status: 404,
  code: 'NOT_FOUND',
  detail: 'The file does not exist or is not visible to you.',
};
class GrantAll implements FileAccessPolicy {
  public readonly resourceType = 'test';
  public readonly canRead = jest.fn<FileAccessPolicy['canRead']>().mockResolvedValue(true);
}
const GRANT_ALL: Type<FileAccessPolicy> = GrantAll;
// Ignored by git (uploads/), removed after each test.
const DIRECTORY = path.resolve('apps/api/uploads/files-integration-spec');

// Stands for a resource route such as PUT /me/avatar.
@Controller('test-uploads')
class TestUploadController {
  public constructor(private readonly storage: FileStorageService) {}

  @Post()
  @UploadImage()
  public async upload(@UploadedFile() file: UploadedImage | undefined): Promise<{ id: string }> {
    return { id: await this.storage.storeImage(file) };
  }
}

function testModule(files: DynamicModule): DynamicModule {
  @Module({ imports: [files], controllers: [TestUploadController] })
  class TestModule {}
  return { module: TestModule };
}

const startedApps: INestApplication[] = [];

afterEach(async () => {
  await Promise.all(
    startedApps.splice(0).map(async (app) => {
      await app.close();
    }),
  );
  await rm(DIRECTORY, { recursive: true, force: true });
});

async function startApp(policies: readonly Type<FileAccessPolicy>[]): Promise<string> {
  const moduleReference = await Test.createTestingModule({
    imports: [testModule(FilesModule.forRoot(DIRECTORY, policies))],
  }).compile();
  const app = moduleReference.createNestApplication();
  startedApps.push(app);
  app.useLogger(false);
  configureApp(app, createTestEnvironment({ filesDirectory: DIRECTORY }));
  await app.listen(0, '127.0.0.1');
  return `${await app.getUrl()}/api/v1`;
}

async function upload(
  baseUrl: string,
  content: Buffer,
  type: string,
  name: string,
): Promise<Response> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(content)], { type }), name);
  return await fetch(`${baseUrl}/test-uploads`, { method: 'POST', body: form });
}

async function createJpegWithGps(): Promise<Buffer> {
  return await sharp({ create: { width: 8, height: 8, channels: 3, background: '#8e44ad' } })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 24/1' } })
    .jpeg()
    .toBuffer();
}

describe('Files: upload then read (integration)', () => {
  it('serves the uploaded photo, re-encoded and without its GPS position', async () => {
    const baseUrl = await startApp([GRANT_ALL]);

    const created = await upload(baseUrl, await createJpegWithGps(), 'image/jpeg', 'photo.jpg');
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const response = await fetch(`${baseUrl}/files/${id}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe('private, no-cache');
    expect(response.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(response.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(response.headers.get('content-disposition')).toMatch(
      /^inline; filename="[\da-f-]{36}\.jpeg"$/u,
    );
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    expect(metadata.format).toBe('jpeg');
    expect(metadata.exif).toBeUndefined();
  });

  it('answers 404 to a caller without right on the file (no policy grants it)', async () => {
    const baseUrl = await startApp([]);
    const created = await upload(baseUrl, await createJpegWithGps(), 'image/jpeg', 'photo.jpg');
    const { id } = (await created.json()) as { id: string };

    const response = await fetch(`${baseUrl}/files/${id}`);

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    await expect(response.json()).resolves.toMatchObject(NOT_FOUND);
  });

  it('serves a file asked for with its id in uppercase', async () => {
    const baseUrl = await startApp([GRANT_ALL]);
    const created = await upload(baseUrl, await createJpegWithGps(), 'image/jpeg', 'photo.jpg');
    const { id } = (await created.json()) as { id: string };

    const response = await fetch(`${baseUrl}/files/${id.toUpperCase()}`);

    expect(response.status).toBe(200);
  });

  it.each(['0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00', 'not-a-uuid', '..%2F..%2Fpackage.json'])(
    'answers 404 for the unknown or malformed id %j',
    async (id) => {
      const baseUrl = await startApp([GRANT_ALL]);

      const response = await fetch(`${baseUrl}/files/${id}`);

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toMatchObject(NOT_FOUND);
    },
  );
});

describe('Files: revalidation (integration)', () => {
  it('answers 304 without the body to a client that holds the file, after the access check', async () => {
    const baseUrl = await startApp([GRANT_ALL]);
    const created = await upload(baseUrl, await createJpegWithGps(), 'image/jpeg', 'photo.jpg');
    const { id } = (await created.json()) as { id: string };
    const first = await fetch(`${baseUrl}/files/${id}`);
    const tag = first.headers.get('etag') ?? '';
    expect(tag).toBe(`"${id}"`);

    const again = await fetch(`${baseUrl}/files/${id}`, { headers: { 'If-None-Match': tag } });
    const weak = await fetch(`${baseUrl}/files/${id}`, {
      headers: { 'If-None-Match': `W/${tag}` },
    });
    const other = await fetch(`${baseUrl}/files/${id}`, { headers: { 'If-None-Match': '"x"' } });

    expect(again.status).toBe(304);
    expect(again.headers.get('cache-control')).toBe('private, no-cache');
    const body = await again.arrayBuffer();
    expect(body.byteLength).toBe(0);
    expect(weak.status).toBe(304);
    expect(other.status).toBe(200);
  });

  it('does not answer 304 to a caller without right on the file', async () => {
    const baseUrl = await startApp([]);
    const created = await upload(baseUrl, await createJpegWithGps(), 'image/jpeg', 'photo.jpg');
    const { id } = (await created.json()) as { id: string };

    const response = await fetch(`${baseUrl}/files/${id}`, {
      headers: { 'If-None-Match': `"${id}"` },
    });

    expect(response.status).toBe(404);
  });
});

describe('Files: refused uploads (integration)', () => {
  it('answers 400 with the accepted formats and size for a text file named .png', async () => {
    const baseUrl = await startApp([GRANT_ALL]);

    const response = await upload(
      baseUrl,
      Buffer.from('this is not an image'),
      'image/png',
      'fake.png',
    );

    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    await expect(response.json()).resolves.toMatchObject(INVALID_IMAGE);
  });

  it('answers 400, not 413, for a file larger than 5 MB', async () => {
    const baseUrl = await startApp([GRANT_ALL]);

    const response = await upload(
      baseUrl,
      Buffer.alloc(MAX_IMAGE_BYTES + 1),
      'image/png',
      'big.png',
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject(INVALID_IMAGE);
  });

  it('answers 400 with the parser message for a file sent under another field', async () => {
    const baseUrl = await startApp([GRANT_ALL]);
    const photo = new Blob([new Uint8Array(await createJpegWithGps())], { type: 'image/jpeg' });
    const form = new FormData();
    form.append('image', photo, 'photo.jpg');

    const response = await fetch(`${baseUrl}/test-uploads`, { method: 'POST', body: form });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ status: 400, code: 'BAD_REQUEST' });
  });

  it('answers 400 with the same message when the request has no file', async () => {
    const baseUrl = await startApp([GRANT_ALL]);

    const response = await fetch(`${baseUrl}/test-uploads`, {
      method: 'POST',
      body: new FormData(),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject(INVALID_IMAGE);
  });
});
