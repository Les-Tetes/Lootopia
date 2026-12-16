import { once } from 'node:events';

import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import sharp from 'sharp';

import {
  DECODE_TIMEOUT_SECONDS,
  detectImageType,
  INVALID_IMAGE_DETAIL,
  limitConcurrency,
  MAX_IMAGE_BYTES,
  MAX_PARALLEL_DECODES,
  MAX_WAITING_DECODES,
  processImage,
} from './image';

import type { ImageType } from './image';
import type { Sharp } from 'sharp';

// The prototype of the sharp pipelines, to watch or replace one of their steps.
const sharpPrototype = (sharp as unknown as { prototype: Sharp }).prototype;

afterEach(() => {
  jest.restoreAllMocks();
});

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

// Varied pixels, so that the entropy-coded data of the JPEG is long enough to be altered in its middle.
async function createVariedJpeg(): Promise<Buffer> {
  const pixels = Buffer.from(Array.from({ length: 64 * 64 * 3 }, (_value, index) => (index * 7919) % 256));
  return await sharp(pixels, { raw: { width: 64, height: 64, channels: 3 } }).jpeg().toBuffer();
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

  it('refuses a JPEG whose pixel data is cut off behind valid headers', async () => {
    const jpeg = await createVariedJpeg();
    const cutOff = jpeg.subarray(0, Math.floor(jpeg.length * 0.6));

    await expectInvalidImage(processImage({ buffer: cutOff, mimetype: 'image/jpeg' }));
  });

  it('accepts a JPEG with extra bytes between its header markers, as some cameras write', async () => {
    const jpeg = await createVariedJpeg();
    // Before the Huffman tables (DHT marker): libjpeg warns about the extraneous bytes and goes on.
    const tablesStart = jpeg.indexOf(Buffer.from([0xFF, 0xC4]));
    const padded = Buffer.concat([jpeg.subarray(0, tablesStart), Buffer.from([0xAB, 0xAB, 0xAB, 0xAB]), jpeg.subarray(tablesStart)]);

    const image = await processImage({ buffer: padded, mimetype: 'image/jpeg' });

    expect(image.type).toBe('jpeg');
  });

  it('accepts a JPEG that only makes the decoder warn, as some phones produce', async () => {
    // A stray restart marker in the middle of the entropy-coded data: libjpeg warns and goes on decoding.
    const quirky = await createVariedJpeg();
    quirky.writeUInt16BE(0xFF_D3, Math.floor(quirky.length * 0.6));

    const image = await processImage({ buffer: quirky, mimetype: 'image/jpeg' });

    expect(image.type).toBe('jpeg');
    expect(detectImageType(image.content)).toBe('jpeg');
  });

  it.each(['text/plain', 'application/octet-stream'])('accepts an image whose declared type is generic (%j): the content decides', async (mimetype) => {
    const image = await processImage({ buffer: await createImage('png'), mimetype });

    expect(image.type).toBe('png');
  });

  it('refuses a text file whose declared type is generic', async () => {
    await expectInvalidImage(processImage({ buffer: Buffer.from('not an image'), mimetype: 'application/octet-stream' }));
  });

  it('accepts the declared type whatever its case', async () => {
    const image = await processImage({ buffer: await createImage('webp'), mimetype: 'IMAGE/WEBP' });

    expect(image.type).toBe('webp');
  });

  it.each(['image/jpg', 'image/jpeg; charset=binary'])('accepts a JPEG image declared as %j', async (mimetype) => {
    const image = await processImage({ buffer: await createImage('jpeg'), mimetype });

    expect(image.type).toBe('jpeg');
  });

});

describe('processImage: size limits', () => {
  it('refuses an image above 50 megapixels, even when its file is small', async () => {
    // 8000 x 6500 = 52 megapixels of one color: a PNG of a few hundred kB.
    const huge = await sharp({ create: { width: 8000, height: 6500, channels: 3, background: '#ffffff' } }).png().toBuffer();
    expect(huge.length).toBeLessThan(MAX_IMAGE_BYTES);

    await expectInvalidImage(processImage({ buffer: huge, mimetype: 'image/png' }));
  });

  it('refuses an image whose decoded size is above 200 MB, although it has less than 50 megapixels', async () => {
    // 5100 x 5100 = 26 megapixels of 16-bit RGBA, 8 bytes each: 208 MB decoded, a PNG of a few hundred kB.
    const deep = await sharp({ create: { width: 5100, height: 5100, channels: 4, background: '#ffffffff' } })
      .toColourspace('rgb16')
      .png()
      .toBuffer();
    expect(deep.length).toBeLessThan(MAX_IMAGE_BYTES);

    await expectInvalidImage(processImage({ buffer: deep, mimetype: 'image/png' }));
  });

  it('refuses an image whose header gives no number of channels (decoded size unknown)', async () => {
    const metadata = { width: 8, height: 8, depth: 'uchar' } as unknown as sharp.Metadata;
    const png = await createImage('png');
    jest.spyOn(sharpPrototype, 'metadata').mockResolvedValueOnce(metadata);
    const toBuffer = jest.spyOn(sharpPrototype, 'toBuffer');

    await expectInvalidImage(processImage({ buffer: png, mimetype: 'image/png' }));
    expect(toBuffer).not.toHaveBeenCalled();
  });
});

describe('processImage: slow and simultaneous decodes', () => {
  it('stops a decode that takes too long', async () => {
    const timeout = jest.spyOn(sharpPrototype, 'timeout');

    await processImage({ buffer: await createImage('png'), mimetype: 'image/png' });

    expect(timeout).toHaveBeenCalledWith({ seconds: DECODE_TIMEOUT_SECONDS });
  });

  it('answers 400 when the decode is stopped by the timeout', async () => {
    const png = await createImage('png');
    jest.spyOn(sharpPrototype, 'toBuffer').mockRejectedValueOnce(new Error('timeout: 10s exceeded'));

    await expectInvalidImage(processImage({ buffer: png, mimetype: 'image/png' }));
  });

  it('answers 503 without decoding when too many uploads already wait', async () => {
    const png = await createImage('png');
    // Every decode hangs until the event `release` is emitted.
    const gate = new EventTarget();
    const hanging = new Promise<void>((resolve) => {
      gate.addEventListener('release', () => {
        resolve();
      });
    });
    jest.spyOn(sharpPrototype, 'toBuffer').mockImplementation((async () => {
      await hanging;
      return png;
    }) as never);
    const accepted = Array.from({ length: MAX_PARALLEL_DECODES + MAX_WAITING_DECODES }, async () =>
      await processImage({ buffer: png, mimetype: 'image/png' }),
    );
    await flushPromises();

    const refused = processImage({ buffer: png, mimetype: 'image/png' });

    await expect(refused).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(refused).rejects.toMatchObject({ response: { code: 'UPLOADS_BUSY' } });
    gate.dispatchEvent(new Event('release'));
    await expect(Promise.all(accepted)).resolves.toHaveLength(MAX_PARALLEL_DECODES + MAX_WAITING_DECODES);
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

describe('processImage: metadata removal in every format', () => {
  it.each(['jpeg', 'png', 'webp'] as const)('removes the EXIF, XMP and ICC data of a %s image', async (type) => {
    const xmp =
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description>SecretXmp</rdf:Description></rdf:RDF></x:xmpmeta>';
    const source = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#27ae60' } })
      .withIccProfile('p3')
      .withExif({ IFD0: { Make: 'TestPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 24/1' } })
      .withXmp(xmp)
      .toFormat(type)
      .toBuffer();
    const original = await sharp(source).metadata();
    expect([original.exif, original.xmp, original.icc].every((data) => data !== undefined)).toBe(true);

    const image = await processImage({ buffer: source, mimetype: `image/${type}` });

    const metadata = await sharp(image.content).metadata();
    expect({ exif: metadata.exif, xmp: metadata.xmp, icc: metadata.icc }).toEqual({ exif: undefined, xmp: undefined, icc: undefined });
    expect(image.content.includes('TestPhone') || image.content.includes('SecretXmp')).toBe(false);
  });
});


async function flushPromises(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
}

async function failingTask(): Promise<never> {
  await flushPromises();
  throw new Error('decode failed');
}

function queueFull(): Error {
  return new Error('queue full');
}

async function succeedingTask(): Promise<string> {
  await flushPromises();
  return 'next';
}

describe('limitConcurrency', () => {
  it('runs at most the given number of tasks at once, the next ones in their order of arrival', async () => {
    const run = limitConcurrency(2, 2, queueFull);
    // Task n ends when the event `end-n` is emitted.
    const ends = new EventTarget();
    const started: number[] = [];
    const results = [0, 1, 2, 3].map(async (index) =>
      await run(async () => {
        started.push(index);
        await once(ends, `end-${String(index)}`);
        return index;
      }),
    );

    await flushPromises();
    expect(started).toEqual([0, 1]);

    ends.dispatchEvent(new Event('end-1'));
    await flushPromises();
    expect(started).toEqual([0, 1, 2]);

    ends.dispatchEvent(new Event('end-0'));
    ends.dispatchEvent(new Event('end-2'));
    await flushPromises();
    ends.dispatchEvent(new Event('end-3'));
    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2, 3]);
  });

  it('frees the slot of a task that fails', async () => {
    const run = limitConcurrency(1, 0, queueFull);

    await expect(run(failingTask)).rejects.toThrow('decode failed');
    await expect(run(succeedingTask)).resolves.toBe('next');
  });

  it('refuses a task at once when the waiting list is full, and accepts one again once a place is free', async () => {
    const run = limitConcurrency(1, 1, queueFull);
    const ends = new EventTarget();
    const first = run(async () => {
      await once(ends, 'end');
      return 'first';
    });
    const second = run(succeedingTask);

    await expect(run(succeedingTask)).rejects.toThrow('queue full');
    ends.dispatchEvent(new Event('end'));
    await expect(Promise.all([first, second])).resolves.toEqual(['first', 'next']);
    await expect(run(succeedingTask)).resolves.toBe('next');
  });
});
