// Storage of the uploaded files on the server disk volume (cahier § 8.1), reusable by every module.
// A file is named by a random UUID: no path is ever built from user input.
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, rm } from 'node:fs/promises';
import path from 'node:path';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { IMAGE_CONTENT_TYPES, invalidImage, processImage } from './image';

import type { ImageType, UploadedImage } from './image';

export const FILES_DIRECTORY = Symbol('FILES_DIRECTORY');

export interface StoredFile {
  readonly content: Buffer;
  readonly contentType: string;
  readonly type: ImageType;
}

// Personal photos: readable by the account of the API only.
const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
// A symbolic link put in the directory is not followed (the flag does not exist on Windows).
const READ_FLAGS = constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW);

const UUID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u;

// Missing file (ENOENT), or symbolic link refused by O_NOFOLLOW (ELOOP): answered as unknown.
// Read from the error code: `instanceof Error` fails for an error created in another realm.
function isMissingFile(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null ? (error as NodeJS.ErrnoException).code : undefined;
  return code === 'ENOENT' || code === 'ELOOP';
}

// A cleanup step after a failed write: the error to report to the client stays the one of the write.
async function cleanUp(
  step: () => Promise<unknown>,
  onError?: (error: unknown) => void,
): Promise<void> {
  try {
    await step();
  } catch (error: unknown) {
    onError?.(error);
  }
}

@Injectable()
export class FileStorageService {
  private readonly logger = new Logger(FileStorageService.name);

  public constructor(@Inject(FILES_DIRECTORY) private readonly directory: string) {}

  // The extension keeps the type of the file, so that it is served with the right content type.
  private path(id: string, type: ImageType): string {
    return path.join(this.directory, `${id}.${type}`);
  }

  // Checks and re-encodes the image (400 when refused), saves it and returns its id. `squareSide`: the image is
  // cropped to a square of that side at most (an avatar shown at 64 px does not need the 5 MB photo).
  public async storeImage(upload: UploadedImage | undefined, squareSide?: number): Promise<string> {
    if (upload === undefined) {
      throw invalidImage();
    }
    const image = await processImage(upload, squareSide);
    const id = randomUUID();
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- configured base directory (FILES_DIRECTORY), no user input
    await mkdir(this.directory, { recursive: true, mode: DIRECTORY_MODE });
    const file = this.path(id, image.type);
    // `wx`: never overwrites an existing file (nor removes it below, since it is not opened).
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- configured base directory + random UUID generated here, no user input
    const handle = await open(file, 'wx', FILE_MODE);
    try {
      // sync(): the content of the file is on the disk before its id is returned, even if the server stops right
      // after. The directory entry is not flushed: a power cut right after may still lose the file.
      await handle.writeFile(image.content);
      await handle.sync();
      await handle.close();
    } catch (error: unknown) {
      // A failed write (disk full...) must not leave a partial file that nothing would read or remove.
      await cleanUp(async () => {
        await handle.close();
      });
      // A file that cannot be removed (held by another process...) is logged by its id, to be removed by hand.
      await cleanUp(
        async () => {
          await rm(file, { force: true });
        },
        (cleanupError: unknown) => {
          const code = (cleanupError as NodeJS.ErrnoException).code ?? 'unknown error';
          this.logger.warn(`Partial file ${id}.${image.type} could not be removed (${code}).`);
        },
      );
      throw error;
    }
    return id;
  }

  /*
  Removes the file (a replaced avatar, for example): a personal photo is not kept once nothing points to it.
  An unknown or malformed id does nothing. A failure is logged by the id and not thrown: the change of
  the resource is already saved, the file is then removed by hand.
  */
  public async remove(id: string): Promise<void> {
    if (!UUID_PATTERN.test(id)) {
      return;
    }
    for (const type of IMAGE_CONTENT_TYPES.keys()) {
      await cleanUp(
        async () => {
          await rm(this.path(id, type), { force: true });
        },
        (error: unknown) => {
          const code = (error as NodeJS.ErrnoException).code ?? 'unknown error';
          this.logger.warn(`File ${id}.${type} could not be removed (${code}).`);
        },
      );
    }
  }

  // The file and its content type, or undefined when the id is unknown or malformed.
  public async read(id: string): Promise<StoredFile | undefined> {
    if (!UUID_PATTERN.test(id)) {
      return undefined;
    }
    for (const [type, contentType] of IMAGE_CONTENT_TYPES) {
      try {
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- configured base directory + id validated as a UUID above + fixed extension
        const handle = await open(this.path(id, type), READ_FLAGS);
        try {
          return { content: await handle.readFile(), contentType, type };
        } finally {
          await handle.close();
        }
      } catch (error: unknown) {
        if (!isMissingFile(error)) {
          throw error;
        }
      }
    }
    return undefined;
  }
}
