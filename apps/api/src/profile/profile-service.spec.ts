// Unit test of the avatar replacement when the account disappears meanwhile (CU6.1, RG-03).
import { describe, expect, it, jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';

import { ProfileService } from './profile.service';

import type { FileStorageService } from '../files/file-storage.service';
import type { UploadedImage } from '../files/image';
import type { ProfileRepository } from './profile.repository';

const NEW_FILE_ID = '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';
const UPLOAD = {} as UploadedImage;

function serviceWith(replaced: { previousUrl: string | null } | undefined): {
  service: ProfileService;
  remove: jest.Mock<(id: string) => Promise<void>>;
} {
  const remove = jest.fn(async (): Promise<void> => {
    await Promise.resolve();
  });
  const storage = {
    storeImage: jest.fn(async (): Promise<string> => {
      await Promise.resolve();
      return NEW_FILE_ID;
    }),
    remove,
  };
  const repository = {
    replaceAvatarUrl: jest.fn(async (): Promise<typeof replaced> => {
      await Promise.resolve();
      return replaced;
    }),
  };
  return {
    service: new ProfileService(
      repository as unknown as ProfileRepository,
      storage as unknown as FileStorageService,
    ),
    remove,
  };
}

describe('ProfileService.replaceAvatar', () => {
  it('replaceAvatar_accountAnonymizedMeanwhile_removesNewFileAndThrows404', async () => {
    const { service, remove } = serviceWith(undefined);

    await expect(service.replaceAvatar('user', UPLOAD)).rejects.toBeInstanceOf(NotFoundException);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(NEW_FILE_ID);
  });
});
