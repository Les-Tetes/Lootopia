// Errors of the PostgreSQL server (SQLSTATE codes): https://www.postgresql.org/docs/current/errcodes-appendix.html
import { DatabaseError } from 'pg';

export const UNIQUE_VIOLATION = '23505';

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof DatabaseError && error.code === UNIQUE_VIOLATION;
}

/*
How a database error is logged: its class, its SQLSTATE code and its stack frames, never its message
or detail. A server error can repeat row values (an e-mail, a hash: "Key (email)=(...) already
exists"); a connection error can name the host, the user or the database.
*/
export function describeDatabaseError(error: Error): string {
  const { code } = error as { code?: unknown };
  // pg names its server errors "error": the class name is clearer in a log.
  const name = error instanceof DatabaseError ? 'DatabaseError' : error.name;
  const frames = (error.stack ?? '')
    .split('\n')
    .filter((line) => line.trimStart().startsWith('at '));
  return [typeof code === 'string' ? `${name} ${code}` : name, ...frames].join('\n');
}

// pg-pool gives no code to this error: no connection became free (pool saturated) or opened in time.
const POOL_TIMEOUT_MESSAGE = 'timeout exceeded when trying to connect';

export function isPoolTimeout(error: unknown): boolean {
  return error instanceof Error && error.message === POOL_TIMEOUT_MESSAGE;
}
