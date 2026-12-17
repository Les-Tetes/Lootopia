import { createHash } from 'node:crypto';

// Key of a client's counter: one for the whole API (the default key also holds the route, which would give each
// route its own limit). It is hashed, as the default key is, so the client IP address is not kept in clear.
export function rateLimitKey(throttlerName: string, tracker: string): string {
  return createHash('sha256').update(`${throttlerName}-${tracker}`).digest('hex');
}
