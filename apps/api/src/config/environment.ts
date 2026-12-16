// Configuration read from environment variables and validated at startup:
// the API refuses to start when a required variable is missing or invalid.

export const ENVIRONMENT = Symbol('ENVIRONMENT');

export interface Environment {
  readonly port: number;
  readonly databaseUrl: string;
  // Swagger interface served only when NODE_ENV is development or test (fail closed, cahier § 8.6).
  readonly isApiDocumentationServed: boolean;
  readonly mail: MailSettings;
}

// SMTP server and sender of the e-mails (cahier § 8.1). Defaults match the local Mailpit of compose.yaml.
export interface MailSettings {
  readonly host: string;
  readonly port: number;
  // true: TLS from the start (port 465); false: STARTTLS when the server offers it.
  readonly secure: boolean;
  // Both set or both absent (Mailpit needs no authentication).
  readonly auth?: { readonly user: string; readonly password: string };
  // Sender shown to the recipient, for example "Lootopia <no-reply@lootopia.fr>".
  readonly from: string;
}

const DEFAULT_PORT = 3000;
const DATABASE_PROTOCOLS = new Set(['postgresql:', 'postgres:']);
const API_DOCS_ENVIRONMENTS = new Set(['development', 'test']);
const DEFAULT_SMTP_HOST = 'localhost';
const DEFAULT_SMTP_PORT = 1025;
const MAX_PORT = 65_535;
const DEFAULT_MAIL_FROM = 'Lootopia <no-reply@lootopia.local>';
// A sender must contain an address: "name@domain" alone or "Name <name@domain>".
const MAIL_FROM_PATTERN = /^(?:[^<>@\s]+@[^<>@\s]+|[^<>]*<[^<>@\s]+@[^<>@\s]+>)$/u;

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

// An unset or blank variable reads as undefined, so that its default applies.
function readOptional(rawValue: string | undefined): string | undefined {
  const value = rawValue?.trim() ?? '';
  return value === '' ? undefined : value;
}

function validateSmtpPort(rawPort: string | undefined): number {
  if (rawPort === undefined) {
    return DEFAULT_SMTP_PORT;
  }
  const port = Number(rawPort);
  if (!Number.isSafeInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error('Invalid configuration: SMTP_PORT must be an integer between 1 and 65535.');
  }
  return port;
}

function isSmtpSecure(rawSecure: string | undefined): boolean {
  if (rawSecure === undefined || rawSecure === 'false') {
    return false;
  }
  if (rawSecure === 'true') {
    return true;
  }
  throw new Error('Invalid configuration: SMTP_SECURE must be true or false.');
}

// The messages never include the password.
function validateSmtpAuth(variables: NodeJS.ProcessEnv): MailSettings['auth'] {
  const user = readOptional(variables['SMTP_USER']);
  const password = readOptional(variables['SMTP_PASSWORD']);
  if (user === undefined && password === undefined) {
    return undefined;
  }
  if (user === undefined || password === undefined) {
    throw new Error('Invalid configuration: SMTP_USER and SMTP_PASSWORD must be set together.');
  }
  return { user, password };
}

function validateMailFrom(rawFrom: string | undefined): string {
  const from = rawFrom ?? DEFAULT_MAIL_FROM;
  if (!MAIL_FROM_PATTERN.test(from)) {
    throw new Error('Invalid configuration: MAIL_FROM must contain an e-mail address, such as Lootopia <no-reply@example.org>.');
  }
  return from;
}

function validateMailSettings(variables: NodeJS.ProcessEnv): MailSettings {
  const auth = validateSmtpAuth(variables);
  return {
    host: readOptional(variables['SMTP_HOST']) ?? DEFAULT_SMTP_HOST,
    port: validateSmtpPort(readOptional(variables['SMTP_PORT'])),
    secure: isSmtpSecure(readOptional(variables['SMTP_SECURE'])?.toLowerCase()),
    ...(auth !== undefined && { auth }),
    from: validateMailFrom(readOptional(variables['MAIL_FROM'])),
  };
}

export function validateEnvironment(variables: NodeJS.ProcessEnv): Environment {
  return {
    port: resolvePort(variables['PORT']),
    databaseUrl: validateDatabaseUrl(variables['DATABASE_URL']),
    isApiDocumentationServed: API_DOCS_ENVIRONMENTS.has(variables['NODE_ENV']?.trim().toLowerCase() ?? ''),
    mail: validateMailSettings(variables),
  };
}
