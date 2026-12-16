// Access check of GET /files/{id}: a file is read with the same rights as the resource it is
// attached to (cahier § 8.6). Each resource type that holds files (avatar, hunt visual, hint image,
// badge, answer photo) gives one policy; the files module asks all of them.
export const FILE_ACCESS_POLICIES = Symbol('FILE_ACCESS_POLICIES');

export interface FileAccessPolicy {
  // Name of the resource type, for the logs and the reader of the code (for example 'avatar').
  readonly resourceType: string;
  // True when the file is attached to a resource of this type that the caller may see.
  // `request` is the HTTP request: the authentication tickets give it its typed user.
  canRead(fileId: string, request: unknown): Promise<boolean>;
}

// Denied unless a policy grants it: with no policy registered, every file answers 404.
export async function canReadFile(
  policies: readonly FileAccessPolicy[],
  fileId: string,
  request: unknown,
): Promise<boolean> {
  for (const policy of policies) {
    if (await policy.canRead(fileId, request)) {
      return true;
    }
  }
  return false;
}
