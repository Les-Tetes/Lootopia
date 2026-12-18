import { Module } from '@nestjs/common';

import { ProfileController } from './profile.controller';
import { ProfileRepository } from './profile.repository';
import { ProfileService } from './profile.service';

// GET/PATCH /me, PUT /me/avatar, PUT /me/consents (CU6.1). Needs DatabaseService (global AppModule)
// and FileStorageService (FilesModule, imported by AppModule).
@Module({
  controllers: [ProfileController],
  providers: [ProfileService, ProfileRepository],
})
export class ProfileModule {}
