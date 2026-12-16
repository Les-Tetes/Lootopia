import { describe, expect, it, jest } from '@jest/globals';

import { canReadFile } from './file-access-policy';

import type { FileAccessPolicy } from './file-access-policy';

const FILE_ID = '0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00';

function policy(resourceType: string, isGranted: boolean): FileAccessPolicy {
  return {
    resourceType,
    canRead: jest.fn<FileAccessPolicy['canRead']>().mockResolvedValue(isGranted),
  };
}

describe('canReadFile', () => {
  it('denies when no policy is registered', async () => {
    await expect(canReadFile([], FILE_ID, {})).resolves.toBe(false);
  });

  it('denies when every policy denies', async () => {
    await expect(
      canReadFile([policy('avatar', false), policy('badge', false)], FILE_ID, {}),
    ).resolves.toBe(false);
  });

  it('grants when one policy grants', async () => {
    await expect(
      canReadFile([policy('avatar', false), policy('badge', true)], FILE_ID, {}),
    ).resolves.toBe(true);
  });
});
