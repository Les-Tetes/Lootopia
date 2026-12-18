// Integration test of PUT /me/avatar and of the avatar access policy (issue #32, CU6.1, cahier § 8.6).
import { readdir } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from '@jest/globals';
import sharp from 'sharp';

import { MAX_IMAGE_BYTES } from '../files/image';

import { bodyOf, useProfileTestApp } from './testing/profile-test-app';

// Ignored by git (uploads/), removed after the tests of the file.
const DIRECTORY = path.resolve('apps/api/uploads/profile-avatar-spec');
const app = useProfileTestApp(DIRECTORY);

const INVALID_IMAGE = {
  status: 400,
  code: 'INVALID_IMAGE',
  detail: 'The file must be a JPEG, PNG or WebP image of 5 MB at most.',
};

async function createPng(background = '#c0392b'): Promise<Buffer> {
  return await sharp({ create: { width: 8, height: 8, channels: 3, background } })
    .png()
    .toBuffer();
}

describe('PUT /me/avatar (CU6.1)', () => {
  it('replaceAvatar_validPng_setsAvatarReadableByOtherPlayers', async () => {
    const player = await app.player();
    const otherPlayer = await app.player();

    const response = await app.uploadAvatar(player, await createPng(), 'image/png');

    expect(response.status).toBe(200);
    const { avatarFileId } = await bodyOf<{ avatarFileId: string }>(response);
    expect(avatarFileId).toMatch(/^[\da-f-]{36}$/u);
    const ownRead = await app.readFile(player, avatarFileId);
    expect(ownRead.status).toBe(200);
    expect(ownRead.headers.get('content-type')).toBe('image/png');
    const otherRead = await app.readFile(otherPlayer, avatarFileId);
    expect(otherRead.status).toBe(200);
  });

  it('replaceAvatar_textNamedAsPng_returns400InvalidImage', async () => {
    const player = await app.player();

    const response = await app.uploadAvatar(player, Buffer.from('not an image'), 'image/png');

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject(INVALID_IMAGE);
    await expect(bodyOf(app.me(player))).resolves.toMatchObject({ avatarFileId: null });
  });

  it('replaceAvatar_over5MB_returns400InvalidImage', async () => {
    const player = await app.player();
    const tooBig = Buffer.concat([await createPng(), Buffer.alloc(MAX_IMAGE_BYTES)]);

    const response = await app.uploadAvatar(player, tooBig, 'image/png');

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject(INVALID_IMAGE);
  });

  it('replaceAvatar_secondUpload_removesPreviousFile', async () => {
    const player = await app.player();
    const firstPng = await createPng();
    const first = await bodyOf<{ avatarFileId: string }>(
      app.uploadAvatar(player, firstPng, 'image/png'),
    );

    const response = await app.uploadAvatar(player, await createPng('#2980b9'), 'image/png');

    const second = await bodyOf<{ avatarFileId: string }>(response);
    expect(second.avatarFileId).not.toBe(first.avatarFileId);
    const previousRead = await app.readFile(player, first.avatarFileId);
    expect(previousRead.status).toBe(404);
    const files = await readdir(DIRECTORY);
    expect(files).not.toContain(`${first.avatarFileId}.png`);
    expect(files).toContain(`${second.avatarFileId}.png`);
  });

  it('replaceAvatar_noSession_returns401', async () => {
    const png = new Uint8Array(await createPng());
    const form = new FormData();
    form.append('file', new Blob([png], { type: 'image/png' }));

    const response = await fetch(app.url('/api/v1/me/avatar'), { method: 'PUT', body: form });

    expect(response.status).toBe(401);
  });
});

describe('PUT /me/avatar: stored size (performance)', () => {
  it('replaceAvatar_largePhoto_storesA256SquareAndNeverEnlargesASmallOne', async () => {
    const player = await app.player();
    const photo = await sharp({
      create: { width: 1000, height: 600, channels: 3, background: '#27ae60' },
    })
      .jpeg()
      .toBuffer();

    const large = await bodyOf<{ avatarFileId: string }>(
      app.uploadAvatar(player, photo, 'image/jpeg'),
    );
    const largeRead = await app.readFile(player, large.avatarFileId);
    const largeSize = await sharp(Buffer.from(await largeRead.arrayBuffer())).metadata();
    const small = await bodyOf<{ avatarFileId: string }>(
      app.uploadAvatar(player, await createPng(), 'image/png'),
    );
    const smallRead = await app.readFile(player, small.avatarFileId);
    const smallSize = await sharp(Buffer.from(await smallRead.arrayBuffer())).metadata();

    expect([largeSize.width, largeSize.height]).toEqual([256, 256]);
    expect([smallSize.width, smallSize.height]).toEqual([8, 8]);
  });
});

describe('PUT /me/avatar: square crop and allowed fields (security)', () => {
  it('replaceAvatar_tallImageUnder256Wide_storesASquareOfItsShorterSide', async () => {
    const player = await app.player();
    const tall = await sharp({
      create: { width: 100, height: 1000, channels: 3, background: '#2980b9' },
    })
      .png()
      .toBuffer();

    const saved = await bodyOf<{ avatarFileId: string }>(
      app.uploadAvatar(player, tall, 'image/png'),
    );
    const read = await app.readFile(player, saved.avatarFileId);
    const size = await sharp(Buffer.from(await read.arrayBuffer())).metadata();

    expect([size.width, size.height]).toEqual([100, 100]);
  });

  it('replaceAvatar_extraTextField_returns400AndKeepsTheAvatar', async () => {
    const player = await app.player();
    const form = new FormData();
    form.append('role', 'ADMIN');
    const png = new Uint8Array(await createPng());
    form.append('file', new Blob([png], { type: 'image/png' }), 'a.png');

    const response = await fetch(app.url('/api/v1/me/avatar'), {
      method: 'PUT',
      headers: { Authorization: `Bearer ${player.accessToken}` },
      body: form,
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'file' }],
    });
    await expect(bodyOf(app.me(player))).resolves.toMatchObject({ avatarFileId: null });
  });
});

describe('GET /files/{id}: avatar policy (cahier § 8.6)', () => {
  it('readFile_unknownFile_returns404', async () => {
    const player = await app.player();

    const response = await app.readFile(player, '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00');

    expect(response.status).toBe(404);
  });
});
