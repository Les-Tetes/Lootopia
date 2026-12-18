// Unit tests of the avatar URL helpers and of the avatar access policy (CU6.1, cahier § 8.6).
import { describe, expect, it, jest } from '@jest/globals';

import { AvatarFilePolicy } from './avatar-file.policy';
import { avatarUrlOf, fileIdOf } from './avatar-url';

import type { DatabaseService } from '../database/database.service';

const FILE_ID = '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';

function policyAnswering(isAvatar: boolean): { policy: AvatarFilePolicy; query: jest.Mock } {
  const query = jest.fn(async () => {
    await Promise.resolve();
    return [{ exists: isAvatar }];
  });
  return { policy: new AvatarFilePolicy({ query } as unknown as DatabaseService), query };
}

describe('avatar URL', () => {
  it('avatarUrlOf_fileId_returnsApiPath', () => {
    expect(avatarUrlOf(FILE_ID)).toBe(`/api/v1/files/${FILE_ID}`);
  });

  it('fileIdOf_apiPath_returnsFileId', () => {
    expect(fileIdOf(`/api/v1/files/${FILE_ID}`)).toBe(FILE_ID);
  });

  it.each([null, 'avatars/player.png'])('fileIdOf_%j_returnsNull', (url) => {
    expect(fileIdOf(url)).toBeNull();
  });
});

describe('AvatarFilePolicy.canRead', () => {
  it('canRead_noUser_returnsFalseWithoutQuery', async () => {
    const { policy, query } = policyAnswering(true);

    await expect(policy.canRead(FILE_ID, {})).resolves.toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it('canRead_userAndAvatar_returnsTrue', async () => {
    const { policy, query } = policyAnswering(true);

    await expect(policy.canRead(FILE_ID, { user: { id: 'u' } })).resolves.toBe(true);
    expect(query).toHaveBeenCalledWith(expect.any(String), [`/api/v1/files/${FILE_ID}`]);
  });

  it('canRead_userAndNotAnAvatar_returnsFalse', async () => {
    const { policy } = policyAnswering(false);

    await expect(policy.canRead(FILE_ID, { user: { id: 'u' } })).resolves.toBe(false);
  });
});
