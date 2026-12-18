import {
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';

import { canReadFile, FILE_ACCESS_POLICIES } from './file-access-policy';
import { FileStorageService } from './file-storage.service';

import type { FileAccessPolicy } from './file-access-policy';

// One answer for an unknown file and a file the caller may not see: its existence is not revealed.
function fileNotFound(): NotFoundException {
  return new NotFoundException({ detail: 'The file does not exist or is not visible to you.' });
}

// The part of the HTTP response used here (an Express response).
interface ResponseWriter {
  status: (code: number) => unknown;
  setHeader: (name: string, value: string) => unknown;
}

// A file never changes under its id (an uploaded image is stored once and replaced by a new id), so the id
// is its entity tag. A client that holds the copy asks again with it: the access check still runs first.
function entityTag(fileId: string): string {
  return `"${fileId}"`;
}

function hasCopy(ifNoneMatch: string | undefined, fileId: string): boolean {
  return (ifNoneMatch ?? '')
    .split(',')
    .some((tag) => tag.trim().replace(/^W\//u, '') === entityTag(fileId));
}

@ApiTags('files')
@Controller('files')
export class FilesController {
  public constructor(
    private readonly storage: FileStorageService,
    @Inject(FILE_ACCESS_POLICIES) private readonly policies: readonly FileAccessPolicy[],
  ) {}

  // Served after the access check, with the rights of the resource the file is attached to (cahier § 8.6).
  @Get(':id')
  // The file may be personal: no shared cache keeps it, the browser checks the rights again before
  // reusing its copy (a 304 answers while it still holds the file), and it never guesses another type.
  @Header('Cache-Control', 'private, no-cache')
  @Header('X-Content-Type-Options', 'nosniff')
  // Opened directly, the file is shown as an image and nothing else: no script, no resource, no
  // embedding by another site, even if a stored type were ever wrong.
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  // Loaded by the pages of the same origin only: the PWA and the API are served together (Caddy, Vite proxy).
  @Header('Cross-Origin-Resource-Policy', 'same-origin')
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'The image.' })
  @ApiNotFoundResponse({ description: 'Unknown file, or not visible to the caller.' })
  public async read(
    @Param('id', new ParseUUIDPipe({ version: '4', exceptionFactory: fileNotFound })) id: string,
    @Req() request: unknown,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) response: ResponseWriter,
  ): Promise<StreamableFile | undefined> {
    // The files are saved under a lowercase UUID; ParseUUIDPipe also accepts uppercase.
    const fileId = id.toLowerCase();
    if (!(await canReadFile(this.policies, fileId, request))) {
      throw fileNotFound();
    }
    // Not changed since the copy of the client: 304 without reading the file from the disk.
    response.setHeader('ETag', entityTag(fileId));
    if (hasCopy(ifNoneMatch, fileId)) {
      response.status(304);
      return undefined;
    }
    const file = await this.storage.read(fileId);
    if (file === undefined) {
      throw fileNotFound();
    }
    return new StreamableFile(file.content, {
      type: file.contentType,
      disposition: `inline; filename="${fileId}.${file.type}"`,
    });
  }
}
