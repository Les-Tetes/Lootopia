// Checks and re-encodes an uploaded image (cahier § 8.6): JPEG, PNG or WebP, 5 MB at most.
// The type is read from the content (magic bytes), never from the name or the declared type alone.
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import sharp from 'sharp';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// A small file can hold a huge image (a PNG of one color compresses well): decoding is limited to
// 50 megapixels, above the photos of current phones, so that one upload cannot exhaust the memory.
export const MAX_IMAGE_PIXELS = 50_000_000;
// The decoded image is also limited to 200 MB (50 megapixels of 4 bytes): a 16-bit image or one with
// an alpha channel has more bytes per pixel. Applying the EXIF orientation may copy it: up to 400 MB per decode.
export const MAX_DECODED_BYTES = 200_000_000;
// At most 2 images are decoded at once (about 800 MB at worst) and 8 more wait their turn, each holding its
// 5 MB file: past that the upload is refused with 503, so that simultaneous decodes cannot exhaust the memory.
// This does not bound the uploads still being received: multer holds each file (5 MB at most) before this
// check, so the number of uploads in progress is left to the rate limiting of the API (issue #78).
export const MAX_PARALLEL_DECODES = 2;
export const MAX_WAITING_DECODES = 8;
// A decode that takes longer (an image built to decode slowly) is stopped, so that it frees its slot.
export const DECODE_TIMEOUT_SECONDS = 10;
export const UPLOADS_BUSY_CODE = 'UPLOADS_BUSY';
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
// Generic types that declare nothing: the content decides. A part sent without a Content-Type is given
// `text/plain` by the multipart parser (busboy), a Blob without a type is sent as `application/octet-stream`.
const UNDECLARED_TYPES: ReadonlySet<string> = new Set(['text/plain', 'application/octet-stream']);
// Bytes of one sample of the decoded image, by sharp depth; an unknown depth counts as the largest.
const SAMPLE_BYTES: ReadonlyMap<string, number> = new Map([
  ['uchar', 1],
  ['char', 1],
  ['ushort', 2],
  ['short', 2],
  ['uint', 4],
  ['int', 4],
  ['float', 4],
]);
const LARGEST_SAMPLE_BYTES = 8;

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

// Runs at most `max` tasks at once; at most `maxWaiting` next ones wait, in their order of arrival,
// and a task beyond them is refused at once with the error given by `whenFull`.
export function limitConcurrency(
  max: number,
  maxWaiting: number,
  whenFull: () => Error,
): <T>(task: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < max) {
      running += 1;
    } else if (waiting.length >= maxWaiting) {
      throw whenFull();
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

export function invalidImage(): BadRequestException {
  return new BadRequestException({ code: INVALID_IMAGE_CODE, detail: INVALID_IMAGE_DETAIL });
}

function uploadsBusy(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: UPLOADS_BUSY_CODE,
    detail: 'Too many images are being processed: try again in a moment.',
  });
}

const runDecode = limitConcurrency(MAX_PARALLEL_DECODES, MAX_WAITING_DECODES, uploadsBusy);

// failOn 'error': a broken or cut-off file is refused, but a JPEG that only makes the decoder warn (as some
// phones produce) is accepted; the re-encoding writes it anew. Same options to read the header and to decode.
const DECODE_OPTIONS = { failOn: 'error', limitInputPixels: MAX_IMAGE_PIXELS } as const;

// Size of the decoded image, read from its header without decoding it.
async function decodedBytes(buffer: Buffer): Promise<number> {
  const { width, height, channels, depth } = await sharp(buffer, DECODE_OPTIONS).metadata();
  return width * height * channels * (SAMPLE_BYTES.get(depth) ?? LARGEST_SAMPLE_BYTES);
}

// rotate() applies the EXIF orientation first, so that the photo keeps its direction without it.
async function reencode(buffer: Buffer, type: ImageType): Promise<Buffer> {
  const size = await decodedBytes(buffer);
  // A size that is not a number (a value missing from the header) is refused too.
  if (!Number.isFinite(size) || size > MAX_DECODED_BYTES) {
    throw invalidImage();
  }
  return await sharp(buffer, DECODE_OPTIONS)
    .timeout({ seconds: DECODE_TIMEOUT_SECONDS })
    .rotate()
    .toFormat(type)
    .toBuffer();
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
  // 503 when too many uploads already wait: the file is not decoded.
  const content = await runDecode(async () => {
    try {
      return await reencode(upload.buffer, type);
    } catch {
      // A truncated or corrupt file behind a valid signature, an image above the limits, or a decode too slow.
      throw invalidImage();
    }
  });
  return { content, type };
}
