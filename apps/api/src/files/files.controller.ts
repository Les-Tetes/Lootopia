import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Req,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { canReadFile, FILE_ACCESS_POLICIES } from './file-access-policy';
import { FileStorageService } from './file-storage.service';

import type { FileAccessPolicy } from './file-access-policy';

// One answer for an unknown file and a file the caller may not see: its existence is not revealed.
function fileNotFound(): NotFoundException {
  return new NotFoundException({ detail: 'The file does not exist or is not visible to you.' });
}

// Any signed-in user (AuthGuard); the access policies then decide per file.
@ApiTags('files')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'UNAUTHENTICATED: no valid session.' })
@Controller('files')
export class FilesController {
  public constructor(
    private readonly storage: FileStorageService,
    @Inject(FILE_ACCESS_POLICIES) private readonly policies: readonly FileAccessPolicy[],
  ) {}

  // Served after the access check, with the rights of the resource the file is attached to (cahier § 8.6).
  @Get(':id')
  // The file may be personal: no shared cache keeps it, the browser checks the rights again before
  // reusing its copy, and it never guesses another type.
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
  ): Promise<StreamableFile> {
    // The files are saved under a lowercase UUID; ParseUUIDPipe also accepts uppercase.
    const fileId = id.toLowerCase();
    if (!(await canReadFile(this.policies, fileId, request))) {
      throw fileNotFound();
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
