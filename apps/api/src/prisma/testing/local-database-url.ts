// Guard of the integration tests: they write to the database, so never against a remote (shared) server.
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

// node-postgres also reads the server from the `host` and `hostaddr` query parameters,
// which override the host name of the URL: a URL that carries them is refused.
export function isLocalDatabaseUrl(url: string): boolean {
  const parsed = new URL(url);
  return (
    LOCAL_HOSTNAMES.has(parsed.hostname) &&
    !parsed.searchParams.has('host') &&
    !parsed.searchParams.has('hostaddr')
  );
}
