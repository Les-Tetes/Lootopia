// Configuration read from environment variables and validated at startup:
// the API refuses to start when a required variable is missing or invalid.
import path from 'node:path';

export const ENVIRONMENT = Symbol('ENVIRONMENT');

export interface Environment {
  readonly port: number;
  readonly databaseUrl: string;
  // Most connections the API opens to PostgreSQL (pool size). Across all API instances, keep the sum under
  // the `max_connections` of the server.
  readonly databasePoolMax: number;
  // Swagger interface served only when NODE_ENV is development or test (fail closed, cahier § 8.6).
  readonly isApiDocumentationServed: boolean;
  // Absolute path of the directory that holds the uploaded files (cahier § 8.1).
  readonly filesDirectory: string;
  // Secret that signs the access tokens (JWT, HS256, cahier § 8.3): at least 32 characters.
  readonly jwtSecret: string;
  // Refresh cookie Secure (sent over https only) unless NODE_ENV is development or test (fail closed,
  // cahier § 8.3): production, staging and an unset NODE_ENV all get it.
  readonly isRefreshCookieSecure: boolean;
  // Only origin allowed by CORS: the PWA (cahier § 8.3, A01).
  readonly pwaOrigin: string;
  // Map tile provider, the only external origin allowed by the CSP (cahier § 8.3, § 8.8).
  readonly mapTileOrigin: string;
  // Global rate limit per client IP address: beyond it, the API answers 429 (cahier § 8.3).
  readonly rateLimit: RateLimit;
  // Number of reverse proxies in front of the API (Caddy, cahier § 8.9) whose X-Forwarded-For is trusted
  // to find the client IP address; 0 when the API is reached directly.
  readonly trustedProxyHops: number;
}

export interface RateLimit {
  readonly limit: number;
  readonly windowMs: number;
}

const DEFAULT_PORT = 3000;
const DATABASE_PROTOCOLS = new Set(['postgresql:', 'postgres:']);
const DEVELOPMENT_ENVIRONMENTS = new Set(['development', 'test']);
const ORIGIN_PROTOCOLS = new Set(['http:', 'https:']);
const DEFAULT_DATABASE_POOL_MAX = 10;
const DEFAULT_RATE_LIMIT = 60;
const DEFAULT_RATE_LIMIT_WINDOW_SECONDS = 60;
const MS_PER_SECOND = 1000;
const DEFAULT_FILES_DIRECTORY = 'uploads';
// Digits only: Number() would also read `0x1`, `1e1` or `1.0`, hiding a typo.
const DECIMAL_INTEGER = /^\d+$/u;
// Caddy is the only proxy (cahier § 8.9): a larger count would trust X-Forwarded-For entries written by the client.
const MAX_TRUSTED_PROXY_HOPS = 5;
const MIN_JWT_SECRET_LENGTH = 32;

// Relative to the working directory of the API when the path is not absolute.
function resolveFilesDirectory(rawDirectory: string | undefined): string {
  const directory = rawDirectory?.trim() ?? '';
  return path.resolve(directory === '' ? DEFAULT_FILES_DIRECTORY : directory);
}

function resolvePort(rawPort: string | undefined): number {
  const port = Number(rawPort);
  return Number.isSafeInteger(port) && port > 0 ? port : DEFAULT_PORT;
}

// The host may be empty (Unix socket given by a `host` parameter): the connection reports it.
function isPostgresUrl(url: string): boolean {
  if (!URL.canParse(url)) {
    return false;
  }
  const { protocol, username, password } = new URL(url);
  return DATABASE_PROTOCOLS.has(protocol) && isDecodable(username) && isDecodable(password);
}

// The driver decodes the user name and password: a bad percent-encoding would fail every query.
function isDecodable(component: string): boolean {
  try {
    decodeURIComponent(component);
    return true;
  } catch {
    return false;
  }
}

// The messages never include the URL itself: it contains the database password.
function validateDatabaseUrl(rawUrl: string | undefined): string {
  // Trimmed so that stray spaces or a Windows line ending never reach the driver.
  const url = rawUrl?.trim() ?? '';
  if (url === '') {
    throw new Error('Invalid configuration: DATABASE_URL is missing (see apps/api/.env.example).');
  }
  if (!isPostgresUrl(url)) {
    throw new Error(
      'Invalid configuration: DATABASE_URL must be a PostgreSQL URL such as postgresql://user:password@host:5432/database.',
    );
  }
  return url;
}

// The message never includes the secret itself.
function validateJwtSecret(rawSecret: string | undefined): string {
  const secret = rawSecret?.trim() ?? '';
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `Invalid configuration: JWT_SECRET must hold at least ${String(MIN_JWT_SECRET_LENGTH)} characters (see apps/api/.env.example).`,
    );
  }
  return secret;
}

// Keeps only the origin (scheme, host and port): a path or a trailing slash would never match. In production, the
// origin must use https: CORS and the CSP must not trust a cleartext origin.
function validateOrigin(name: string, rawUrl: string | undefined, isProduction: boolean): string {
  const url = rawUrl?.trim() ?? '';
  if (url === '') {
    throw new Error(`Invalid configuration: ${name} is missing (see apps/api/.env.example).`);
  }
  if (!URL.canParse(url) || !ORIGIN_PROTOCOLS.has(new URL(url).protocol)) {
    throw new Error(
      `Invalid configuration: ${name} must be an http or https URL such as https://example.com.`,
    );
  }
  const { hostname, origin, protocol } = new URL(url);
  // A tile URL template such as https://{s}.tile.example gives a host the browser refuses in a CSP.
  if (hostname.includes('{')) {
    throw new Error(`Invalid configuration: ${name} must not hold a URL template in its host.`);
  }
  if (isProduction && protocol !== 'https:') {
    throw new Error(`Invalid configuration: ${name} must be an https URL in production.`);
  }
  return origin;
}

// Optional: unset uses the default, but a wrong value stops the API instead of being ignored.
function validatePositiveInteger(
  name: string,
  rawValue: string | undefined,
  defaultValue: number,
): number {
  const value = rawValue?.trim() ?? '';
  if (value === '') {
    return defaultValue;
  }
  const number = DECIMAL_INTEGER.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`Invalid configuration: ${name} must be a positive integer.`);
  }
  return number;
}

// Optional, 0 when unset; a wrong value stops the API.
function validateTrustedProxyHops(rawValue: string | undefined): number {
  const value = rawValue?.trim() ?? '';
  if (value === '') {
    return 0;
  }
  const number = DECIMAL_INTEGER.test(value) ? Number(value) : NaN;
  if (Number.isNaN(number) || number > MAX_TRUSTED_PROXY_HOPS) {
    throw new Error(
      `Invalid configuration: TRUSTED_PROXY_HOPS must be an integer from 0 to ${String(MAX_TRUSTED_PROXY_HOPS)}.`,
    );
  }
  return number;
}

export function validateEnvironment(variables: NodeJS.ProcessEnv): Environment {
  const nodeEnvironment = variables['NODE_ENV']?.trim().toLowerCase() ?? '';
  const isProduction = nodeEnvironment === 'production';
  return {
    port: resolvePort(variables['PORT']),
    databaseUrl: validateDatabaseUrl(variables['DATABASE_URL']),
    databasePoolMax: validatePositiveInteger(
      'DATABASE_POOL_MAX',
      variables['DATABASE_POOL_MAX'],
      DEFAULT_DATABASE_POOL_MAX,
    ),
    isApiDocumentationServed: DEVELOPMENT_ENVIRONMENTS.has(nodeEnvironment),
    pwaOrigin: validateOrigin('PWA_ORIGIN', variables['PWA_ORIGIN'], isProduction),
    mapTileOrigin: validateOrigin('MAP_TILE_ORIGIN', variables['MAP_TILE_ORIGIN'], isProduction),
    rateLimit: {
      limit: validatePositiveInteger('RATE_LIMIT', variables['RATE_LIMIT'], DEFAULT_RATE_LIMIT),
      windowMs:
        validatePositiveInteger(
          'RATE_LIMIT_WINDOW_SECONDS',
          variables['RATE_LIMIT_WINDOW_SECONDS'],
          DEFAULT_RATE_LIMIT_WINDOW_SECONDS,
        ) * MS_PER_SECOND,
    },
    trustedProxyHops: validateTrustedProxyHops(variables['TRUSTED_PROXY_HOPS']),
    filesDirectory: resolveFilesDirectory(variables['FILES_DIRECTORY']),
    jwtSecret: validateJwtSecret(variables['JWT_SECRET']),
    isRefreshCookieSecure: !DEVELOPMENT_ENVIRONMENTS.has(nodeEnvironment),
  };
}
