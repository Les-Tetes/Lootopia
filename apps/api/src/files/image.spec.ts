import { describe, expect, it } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

import { detectImageType, INVALID_IMAGE_DETAIL, MAX_IMAGE_BYTES, processImage } from './image';

import type { ImageType } from './image';

async function createImage(type: ImageType): Promise<Buffer> {
  return await sharp({ create: { width: 8, height: 8, channels: 3, background: '#c0392b' } }).toFormat(type).toBuffer();
}

// A JPEG photo as a phone takes it: with a GPS position in its EXIF data.
async function createJpegWithGps(): Promise<Buffer> {
  return await sharp({ create: { width: 8, height: 8, channels: 3, background: '#2980b9' } })
    .withExif({ IFD0: { Make: 'TestPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 24/1' } })
    .jpeg()
    .toBuffer();
}

async function expectInvalidImage(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(BadRequestException);
  await expect(promise).rejects.toMatchObject({ response: { code: 'INVALID_IMAGE', detail: INVALID_IMAGE_DETAIL } });
}

describe('detectImageType', () => {
  it.each(['jpeg', 'png', 'webp'] as const)('recognizes a %s image from its first bytes', async (type) => {
    expect(detectImageType(await createImage(type))).toBe(type);
  });

  it.each([
    ['a text file', Buffer.from('hello, this is not an image')],
    ['a GIF image', Buffer.from('GIF89a', 'ascii')],
    ['a RIFF file that is not WebP (WAV)', Buffer.from('RIFF0000WAVEfmt ', 'ascii')],
    ['an empty file', Buffer.alloc(0)],
  ])('refuses %s', (_case, buffer) => {
    expect(detectImageType(buffer)).toBeUndefined();
  });
});

describe('processImage: type check', () => {
  it('refuses a text file sent as a .png image', async () => {
    await expectInvalidImage(processImage({ buffer: Buffer.from('not an image at all'), mimetype: 'image/png' }));
  });

  it('refuses a JPEG image declared as PNG (the extension lies about the type)', async () => {
    await expectInvalidImage(processImage({ buffer: await createImage('jpeg'), mimetype: 'image/png' }));
  });

  it('refuses a file with a valid signature but a corrupt content', async () => {
    const png = await createImage('png');

    await expectInvalidImage(processImage({ buffer: png.subarray(0, 40), mimetype: 'image/png' }));
  });

  it('accepts the declared type whatever its case', async () => {
    const image = await processImage({ buffer: await createImage('webp'), mimetype: 'IMAGE/WEBP' });

    expect(image.type).toBe('webp');
  });

  it.each(['image/jpg', 'image/jpeg; charset=binary'])('accepts a JPEG image declared as %j', async (mimetype) => {
    const image = await processImage({ buffer: await createImage('jpeg'), mimetype });

    expect(image.type).toBe('jpeg');
  });

  it('refuses an image above 50 megapixels, even when its file is small', async () => {
    // 8000 x 6500 = 52 megapixels of one color: a PNG of a few hundred kB.
    const huge = await sharp({ create: { width: 8000, height: 6500, channels: 3, background: '#ffffff' } }).png().toBuffer();
    expect(huge.length).toBeLessThan(MAX_IMAGE_BYTES);

    await expectInvalidImage(processImage({ buffer: huge, mimetype: 'image/png' }));
  });
});

// A valid PNG padded after its end: the decoder ignores the trailing bytes.
async function pngOfSize(size: number): Promise<Buffer> {
  const png = await createImage('png');
  return Buffer.concat([png, Buffer.alloc(size - png.length)]);
}

describe('processImage: size limit', () => {
  it('accepts an image of exactly 5 MB', async () => {
    const image = await processImage({ buffer: await pngOfSize(MAX_IMAGE_BYTES), mimetype: 'image/png' });

    expect(image.type).toBe('png');
  });

  it('refuses an image of 5 MB plus one byte', async () => {
    await expectInvalidImage(processImage({ buffer: await pngOfSize(MAX_IMAGE_BYTES + 1), mimetype: 'image/png' }));
  });
});

describe('processImage: metadata removal', () => {
  it('removes the EXIF data, GPS position included, and keeps the format', async () => {
    const photo = await createJpegWithGps();
    const original = await sharp(photo).metadata();
    expect(original.exif).toBeDefined();

    const image = await processImage({ buffer: photo, mimetype: 'image/jpeg' });

    const metadata = await sharp(image.content).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.format).toBe('jpeg');
    expect(image.content.includes('TestPhone')).toBe(false);
  });
});
