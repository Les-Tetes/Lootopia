import { Controller, Get, Header, Inject, NotFoundException, Param, ParseUUIDPipe, Req, StreamableFile } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';

import { canReadFile, FILE_ACCESS_POLICIES } from './file-access-policy';
import { FileStorageService } from './file-storage.service';

import type { FileAccessPolicy } from './file-access-policy';

// One answer for an unknown file and a file the caller may not see: its existence is not revealed.
function fileNotFound(): NotFoundException {
  return new NotFoundException({ detail: 'The file does not exist or is not visible to you.' });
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
  // The file may be personal: no shared cache keeps it, and the browser never guesses another type.
  @Header('Cache-Control', 'private')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'The image.' })
  @ApiNotFoundResponse({ description: 'Unknown file, or not visible to the caller.' })
  public async read(
    @Param('id', new ParseUUIDPipe({ version: '4', exceptionFactory: fileNotFound })) id: string,
    @Req() request: unknown,
  ): Promise<StreamableFile> {
    if (!(await canReadFile(this.policies, id, request))) {
      throw fileNotFound();
    }
    const file = await this.storage.read(id);
    if (file === undefined) {
      throw fileNotFound();
    }
    return new StreamableFile(file.content, { type: file.contentType });
  }
}
