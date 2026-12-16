import { Module } from '@nestjs/common';

import { FILE_ACCESS_POLICIES } from './file-access-policy';
import { FILES_DIRECTORY, FileStorageService } from './file-storage.service';
import { FilesController } from './files.controller';

import type { FileAccessPolicy } from './file-access-policy';
import type { DynamicModule } from '@nestjs/common';

// Upload storage and GET /files/{id}. The modules that attach files to their resources import it
// for FileStorageService and add their FileAccessPolicy to the list below.
@Module({})
export class FilesModule {
  public static forRoot(
    directory: string,
    policies: readonly FileAccessPolicy[] = [],
  ): DynamicModule {
    return {
      module: this,
      controllers: [FilesController],
      providers: [
        { provide: FILES_DIRECTORY, useValue: directory },
        // No policy yet (authentication and the resources come later): every file answers 404.
        { provide: FILE_ACCESS_POLICIES, useValue: policies },
        FileStorageService,
      ],
      exports: [FileStorageService],
    };
  }
}
