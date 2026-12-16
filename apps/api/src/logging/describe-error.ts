// Short description of an error for the logs: its class and its code (ECONNREFUSED, EAUTH...), never its message.
// Driver and SMTP messages may quote an e-mail address, a host or a password (cahier § 8.3, risk R12).
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'unknown error';
  }
  const { code } = error as { code?: unknown };
  return typeof code === 'string' ? `${error.name} ${code}` : error.name;
}
