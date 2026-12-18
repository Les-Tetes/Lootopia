import { Module } from '@nestjs/common';

import { FILE_ACCESS_POLICIES } from './file-access-policy';
import { FILES_DIRECTORY, FileStorageService } from './file-storage.service';
import { FilesController } from './files.controller';

import type { FileAccessPolicy } from './file-access-policy';
import type { DynamicModule, Type } from '@nestjs/common';

// Upload storage and GET /files/{id}. The modules that attach files to their resources import it
// for FileStorageService and add their FileAccessPolicy class to the list given in app.module.ts.
// The policies are providers: they get their dependencies (DatabaseService...) by injection.
@Module({})
export class FilesModule {
  public static forRoot(
    directory: string,
    policies: readonly Type<FileAccessPolicy>[] = [],
  ): DynamicModule {
    return {
      module: this,
      controllers: [FilesController],
      providers: [
        { provide: FILES_DIRECTORY, useValue: directory },
        // Without a policy every file answers 404.
        ...policies,
        {
          provide: FILE_ACCESS_POLICIES,
          useFactory: (...instances: FileAccessPolicy[]): readonly FileAccessPolicy[] => instances,
          inject: [...policies],
        },
        FileStorageService,
      ],
      exports: [FileStorageService],
    };
  }
}
