import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { isUniqueViolation } from '../database/database-errors';
import { FileStorageService } from '../files/file-storage.service';

import { avatarUrlOf, fileIdOf } from './avatar-url';
import { ProfileRepository } from './profile.repository';

import type { UploadedImage } from '../files/image';
import type { UpdateConsentsDto } from './dto/update-consents.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';
import type { Profile } from './profile.repository';

// CU6.1: the other inputs of the form are kept by the client; the field in question is named.
function nicknameTaken(): ConflictException {
  return new ConflictException({
    code: 'NICKNAME_TAKEN',
    detail: 'This nickname is already used.',
    errors: [{ field: 'nickname', message: 'This nickname is already used.' }],
  });
}

function accountMissing(): NotFoundException {
  return new NotFoundException({ detail: 'The account does not exist.' });
}

// Shown at 64 px (4x for dense screens): the stored avatar is at most a 256 px square, a few tens of kB.
const AVATAR_SIDE = 256;

// Profile of the caller (CU6.1). The user id always comes from the session, never from the request.
@Injectable()
export class ProfileService {
  public constructor(
    private readonly repository: ProfileRepository,
    private readonly storage: FileStorageService,
  ) {}

  public async getProfile(userId: string): Promise<Profile> {
    const profile = await this.repository.findProfile(userId);
    // The guard only lets active accounts through: a missing one was anonymized meanwhile.
    if (profile === undefined) {
      throw accountMissing();
    }
    return profile;
  }

  public async updateProfile(userId: string, changes: UpdateProfileDto): Promise<Profile> {
    if (changes.nickname !== undefined) {
      try {
        await this.repository.updateNickname(userId, changes.nickname);
      } catch (error: unknown) {
        // Unique whatever the case (utilisateur_pseudo_lower_key), even between two saves at the same time.
        if (isUniqueViolation(error)) {
          throw nicknameTaken();
        }
        throw error;
      }
    }
    return await this.getProfile(userId);
  }

  // The image is checked and re-encoded (400 INVALID_IMAGE), then replaces the previous avatar, whose file is removed.
  public async replaceAvatar(userId: string, upload: UploadedImage | undefined): Promise<Profile> {
    const fileId = await this.storage.storeImage(upload, AVATAR_SIDE);
    let replaced: Awaited<ReturnType<ProfileRepository['replaceAvatarUrl']>>;
    try {
      replaced = await this.repository.replaceAvatarUrl(userId, avatarUrlOf(fileId));
    } catch (error: unknown) {
      // Not saved: the new file would be attached to nothing.
      await this.storage.remove(fileId);
      throw error;
    }
    if (replaced === undefined) {
      // The account was anonymized after the guard: the new file is attached to nothing.
      await this.storage.remove(fileId);
      throw accountMissing();
    }
    const previousFileId = fileIdOf(replaced.previousUrl);
    if (previousFileId !== null) {
      await this.storage.remove(previousFileId);
    }
    return await this.getProfile(userId);
  }

  public async updateConsents(userId: string, choices: UpdateConsentsDto): Promise<Profile> {
    await this.repository.recordConsents(userId, choices);
    return await this.getProfile(userId);
  }
}
