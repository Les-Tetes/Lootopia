import { Injectable } from '@nestjs/common';

import { DatabaseService } from '../database/database.service';

import { avatarUrlOf } from './avatar-url';

import type { FileAccessPolicy } from '../files/file-access-policy';

/*
GET /files/{id} for an avatar: any signed-in user may see it, as avatars are shown to the other players
(leaderboard, CU2.6). The route already requires a session (AuthGuard); a file attached to nothing stays 404.
A provider of FilesModule: it uses DatabaseService (global) directly.
*/
@Injectable()
export class AvatarFilePolicy implements FileAccessPolicy {
  public readonly resourceType = 'avatar';

  public constructor(private readonly database: DatabaseService) {}

  public async canRead(fileId: string, request: unknown): Promise<boolean> {
    if ((request as { user?: unknown }).user === undefined) {
      return false;
    }
    // utilisateur_avatar_url_idx (100,000 accounts: 4.5 ms -> 0.08 ms).
    const [row] = await this.database.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM utilisateur WHERE avatar_url = $1) AS "exists"',
      [avatarUrlOf(fileId)],
    );
    return row?.exists === true;
  }
}
