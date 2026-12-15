// Configuration read from environment variables and validated at startup:
// the API refuses to start when a required variable is missing or invalid.

export const ENVIRONMENT = Symbol('ENVIRONMENT');

export interface Environment {
  readonly port: number;
  readonly databaseUrl: string;
}

const DEFAULT_PORT = 3000;
const DATABASE_PROTOCOLS = new Set(['postgresql:', 'postgres:']);

function resolvePort(rawPort: string | undefined): number {
  const port = Number(rawPort);
  return Number.isSafeInteger(port) && port > 0 ? port : DEFAULT_PORT;
}

// The host may be empty (Unix socket given by a `host` parameter): the connection reports it.
function isPostgresUrl(url: string): boolean {
  return URL.canParse(url) && DATABASE_PROTOCOLS.has(new URL(url).protocol);
}

// The messages never include the URL itself: it contains the database password.
function validateDatabaseUrl(rawUrl: string | undefined): string {
  // Trimmed so that stray spaces or a Windows line ending never reach the driver.
  const url = rawUrl?.trim() ?? '';
  if (url === '') {
    throw new Error(
      'Invalid configuration: DATABASE_URL is missing (see apps/api/.env.example).',
    );
  }
  if (!isPostgresUrl(url)) {
    throw new Error(
      'Invalid configuration: DATABASE_URL must be a PostgreSQL URL such as postgresql://user:password@host:5432/database.',
    );
  }
  return url;
}

export function validateEnvironment(variables: NodeJS.ProcessEnv): Environment {
  return {
    port: resolvePort(variables['PORT']),
    databaseUrl: validateDatabaseUrl(variables['DATABASE_URL']),
  };
}
