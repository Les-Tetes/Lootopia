import { API_PREFIX } from '../configure-app';

// utilisateur.avatar_url holds the URL of the file in the API, for example /api/v1/files/<id>.
const AVATAR_URL_PREFIX = `/${API_PREFIX}/files/`;

export function avatarUrlOf(fileId: string): string {
  return `${AVATAR_URL_PREFIX}${fileId}`;
}

// The file id of an avatar URL, or null without avatar (or for a URL that is not a stored file).
export function fileIdOf(avatarUrl: string | null): string | null {
  return avatarUrl?.startsWith(AVATAR_URL_PREFIX) === true
    ? avatarUrl.slice(AVATAR_URL_PREFIX.length)
    : null;
}
