// Storage of the uploaded files on the server disk volume (cahier § 8.1), reusable by every module.
// A file is named by a random UUID: no path is ever built from user input.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Inject, Injectable } from '@nestjs/common';

import { IMAGE_CONTENT_TYPES, invalidImage, processImage } from './image';

import type { ImageType, UploadedImage } from './image';

export const FILES_DIRECTORY = Symbol('FILES_DIRECTORY');

export interface StoredFile {
  readonly content: Buffer;
  readonly contentType: string;
}

const UUID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u;

// Read from the error code: `instanceof Error` fails for an error created in another realm.
function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as NodeJS.ErrnoException).code === 'ENOENT';
}

@Injectable()
export class FileStorageService {
  public constructor(@Inject(FILES_DIRECTORY) private readonly directory: string) {}

  // The extension keeps the type of the file, so that it is served with the right content type.
  private path(id: string, type: ImageType): string {
    return path.join(this.directory, `${id}.${type}`);
  }

  // Checks and re-encodes the image (400 when refused), saves it and returns its id.
  public async storeImage(upload: UploadedImage | undefined): Promise<string> {
    if (upload === undefined) {
      throw invalidImage();
    }
    const image = await processImage(upload);
    const id = randomUUID();
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- configured base directory (FILES_DIRECTORY), no user input
    await mkdir(this.directory, { recursive: true });
    // `wx`: never overwrites an existing file.
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- configured base directory + random UUID generated here, no user input
    await writeFile(this.path(id, image.type), image.content, { flag: 'wx' });
    return id;
  }

  // The file and its content type, or undefined when the id is unknown or malformed.
  public async read(id: string): Promise<StoredFile | undefined> {
    if (!UUID_PATTERN.test(id)) {
      return undefined;
    }
    for (const [type, contentType] of IMAGE_CONTENT_TYPES) {
      try {
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- configured base directory + id validated as a UUID above + fixed extension
        return { content: await readFile(this.path(id, type)), contentType };
      } catch (error: unknown) {
        if (!isMissingFile(error)) {
          throw error;
        }
      }
    }
    return undefined;
  }
}
