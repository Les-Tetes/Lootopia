// Valid configuration for the tests, which build the application without reading process.env.
import type { Environment } from '../environment';

export const TEST_PWA_ORIGIN = 'http://localhost:5173';
export const TEST_MAP_TILE_ORIGIN = 'https://tile.openstreetmap.org';

export function createTestEnvironment(overrides: Partial<Environment> = {}): Environment {
  return {
    port: 0,
    // Port 1 is never a PostgreSQL server: a test that needs the database gives its own URL.
    databaseUrl: 'postgresql://user@127.0.0.1:1/unused',
    isApiDocumentationServed: false,
    pwaOrigin: TEST_PWA_ORIGIN,
    mapTileOrigin: TEST_MAP_TILE_ORIGIN,
    rateLimit: { limit: 1000, windowMs: 60_000 },
    trustedProxyHops: 0,
    filesDirectory: 'unused',
    // Test value only, never used to sign a real token.
    jwtSecret: 'test-secret-of-at-least-32-chars!',
    isRefreshCookieSecure: false,
    mail: {
      host: 'localhost',
      port: 1025,
      secure: false,
      from: 'Lootopia <no-reply@lootopia.local>',
    },
    ...overrides,
  };
}
