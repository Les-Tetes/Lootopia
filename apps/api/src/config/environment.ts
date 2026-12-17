// Configuration read from environment variables and validated at startup:
// the API refuses to start when a required variable is missing or invalid.
import path from 'node:path';

export const ENVIRONMENT = Symbol('ENVIRONMENT');

export interface Environment {
  readonly port: number;
  readonly databaseUrl: string;
  // Swagger interface served only when NODE_ENV is development or test (fail closed, cahier § 8.6).
  readonly isApiDocumentationServed: boolean;
  // Absolute path of the directory that holds the uploaded files (cahier § 8.1).
  readonly filesDirectory: string;
  // Secret that signs the access tokens (JWT, HS256, cahier § 8.3): at least 32 characters.
  readonly jwtSecret: string;
  // Refresh cookie Secure (sent over https only) unless NODE_ENV is development or test (fail closed,
  // cahier § 8.3): production, staging and an unset NODE_ENV all get it.
  readonly isRefreshCookieSecure: boolean;
}

const DEFAULT_PORT = 3000;
const DATABASE_PROTOCOLS = new Set(['postgresql:', 'postgres:']);
const DEVELOPMENT_ENVIRONMENTS = new Set(['development', 'test']);
const DEFAULT_FILES_DIRECTORY = 'uploads';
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

export function validateEnvironment(variables: NodeJS.ProcessEnv): Environment {
  const nodeEnvironment = variables['NODE_ENV']?.trim().toLowerCase() ?? '';
  return {
    port: resolvePort(variables['PORT']),
    databaseUrl: validateDatabaseUrl(variables['DATABASE_URL']),
    isApiDocumentationServed: DEVELOPMENT_ENVIRONMENTS.has(nodeEnvironment),
    filesDirectory: resolveFilesDirectory(variables['FILES_DIRECTORY']),
    jwtSecret: validateJwtSecret(variables['JWT_SECRET']),
    isRefreshCookieSecure: !DEVELOPMENT_ENVIRONMENTS.has(nodeEnvironment),
  };
}
