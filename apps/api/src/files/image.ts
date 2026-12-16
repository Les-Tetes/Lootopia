// Checks and re-encodes an uploaded image (cahier § 8.6): JPEG, PNG or WebP, 5 MB at most.
// The type is read from the content (magic bytes), never from the name or the declared type alone.
import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// A small file can hold a huge image (a PNG of one color compresses well): decoding is limited to
// 50 megapixels, above the photos of current phones, so that one upload cannot exhaust the memory.
export const MAX_IMAGE_PIXELS = 50_000_000;
// A decoded 50-megapixel image takes up to 200 MB: at most 2 images are decoded at once, the other
// uploads wait their turn, so that simultaneous uploads cannot exhaust the memory of the server.
export const MAX_PARALLEL_DECODES = 2;
export const INVALID_IMAGE_CODE = 'INVALID_IMAGE';
export const INVALID_IMAGE_DETAIL = 'The file must be a JPEG, PNG or WebP image of 5 MB at most.';

export type ImageType = 'jpeg' | 'png' | 'webp';

export const IMAGE_CONTENT_TYPES: ReadonlyMap<ImageType, string> = new Map([
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
]);

// What the upload gives: the bytes and the type declared by the client.
export interface UploadedImage {
  readonly buffer: Buffer;
  readonly mimetype: string;
}

export interface ProcessedImage {
  readonly content: Buffer;
  readonly type: ImageType;
}

// Declared types also accepted, sent by some clients for a JPEG file.
const DECLARED_TYPE_ALIASES: ReadonlyMap<string, string> = new Map([['image/jpg', 'image/jpeg']]);
// Generic types that declare nothing (a Blob without a type, curl without `;type=`): the content decides.
const UNDECLARED_TYPES: ReadonlySet<string> = new Set(['', 'application/octet-stream']);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const JPEG_SIGNATURE = Buffer.from([0xFF, 0xD8, 0xFF]);

function hasSignature(buffer: Buffer, signature: Buffer | string, offset = 0): boolean {
  const expected = typeof signature === 'string' ? Buffer.from(signature, 'ascii') : signature;
  return buffer.subarray(offset, offset + expected.length).equals(expected);
}

// The type given by the first bytes of the file, or undefined when it is not an accepted image.
export function detectImageType(buffer: Buffer): ImageType | undefined {
  if (hasSignature(buffer, JPEG_SIGNATURE)) {
    return 'jpeg';
  }
  if (hasSignature(buffer, PNG_SIGNATURE)) {
    return 'png';
  }
  // RIFF container: "RIFF", 4 bytes of size, then "WEBP".
  if (hasSignature(buffer, 'RIFF') && hasSignature(buffer, 'WEBP', 8)) {
    return 'webp';
  }
  return undefined;
}

// 'IMAGE/JPG; charset=binary' -> 'image/jpeg': the media type alone, lowercased, without its parameters.
function normalizeDeclaredType(mimetype: string): string {
  const mediaType = (mimetype.split(';', 1)[0] ?? '').trim().toLowerCase();
  return DECLARED_TYPE_ALIASES.get(mediaType) ?? mediaType;
}

// True when the declared type matches the content, or when the client declared no precise type.
function isDeclaredTypeConsistent(type: ImageType, mimetype: string): boolean {
  const declared = normalizeDeclaredType(mimetype);
  return UNDECLARED_TYPES.has(declared) || IMAGE_CONTENT_TYPES.get(type) === declared;
}

// Runs at most `max` tasks at once; the next ones wait, in their order of arrival.
export function limitConcurrency(max: number): <T>(task: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < max) {
      running += 1;
    } else {
      // The slot is handed over by the task that ends, without being released in between.
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
      });
    }
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next === undefined) {
        running -= 1;
      } else {
        next();
      }
    }
  };
}

const runDecode = limitConcurrency(MAX_PARALLEL_DECODES);

export function invalidImage(): BadRequestException {
  return new BadRequestException({ code: INVALID_IMAGE_CODE, detail: INVALID_IMAGE_DETAIL });
}

// Refuses a file that is too big, of another type, or whose declared type lies about its content,
// then re-encodes it: sharp drops every metadata (EXIF, GPS position, XMP, ICC profile...) unless asked to keep it.
export async function processImage(upload: UploadedImage): Promise<ProcessedImage> {
  if (upload.buffer.length > MAX_IMAGE_BYTES) {
    throw invalidImage();
  }
  const type = detectImageType(upload.buffer);
  if (type === undefined || !isDeclaredTypeConsistent(type, upload.mimetype)) {
    throw invalidImage();
  }
  try {
    // rotate() applies the EXIF orientation first, so that the photo keeps its direction without it.
    // failOn 'warning' (sharp's advice for untrusted input): corrupt pixel data is refused too.
    const content = await runDecode(async () =>
      await sharp(upload.buffer, { failOn: 'warning', limitInputPixels: MAX_IMAGE_PIXELS }).rotate().toFormat(type).toBuffer(),
    );
    return { content, type };
  } catch {
    // A truncated or corrupt file behind a valid signature, or an image above MAX_IMAGE_PIXELS.
    throw invalidImage();
  }
}
