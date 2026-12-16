// Masks personal data and secrets in a text before it is logged (cahier § 8.3 « Journaux », A09):
// passwords, tokens and e-mail addresses never reach the logs in clear.

// `Authorization: Bearer ...` or `Basic ...`: the scheme and its credentials go together.
const AUTHORIZATION_CREDENTIALS = /(?<key>authorization["']?\s*[:=]\s*)(?:bearer|basic) \S+/giu;
// `Cookie: a=1; b=2`: a header holds several cookies (spaces and semicolons), so everything up to the end
// of the line goes.
const COOKIE = /(?<key>cookie["']?\s*[:=][ \t]*)\S[^\r\n]*/giu;
// `password=...`, `"accessToken": "..."`: the key stays, the value goes. A quoted value goes up to its closing
// quote (an escaped quote does not close it); otherwise the value goes up to the next space (a few characters
// too many rather than too few). The quoted form is replaced first.
const SECRET_KEY =
  '(?<key>password|passwd|token|secret|authorization)(?<separator>["\']?\\s*[:=]\\s*)';
const SECRET_QUOTED = new RegExp(
  `${SECRET_KEY}(?:"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')`,
  'giu',
);
const SECRET_PLAIN = new RegExp(`${SECRET_KEY}(?!\\[REDACTED\\])\\S+`, 'giu');
// A bearer token written without its key, such as `Bearer eyJhbGciOi...`.
const BEARER_TOKEN = /\bbearer [\w.~+/-]{16,}=*/giu;
// The password of a URL such as postgresql://user:password@host/database. The lengths are capped: without
// a cap, a long line of `//a:` repeated makes every start scan to the end of the line (quadratic time).
const URL_PASSWORD = /(?<prefix>\/\/[^\s:/@]{1,256}:)[^\s@]{1,1024}@/gu;
// A word, an @ and a domain that starts with a letter and holds a dot (not `core@12.6.0`).
const EMAIL = /(?<![\p{L}\p{N}.%+-])[\p{L}\p{N}.%+-]+@\p{L}[\p{L}\p{N}-]*\.[\p{L}\p{N}.-]+/gu;

export function redactSensitiveText(text: string): string {
  return text
    .replaceAll(AUTHORIZATION_CREDENTIALS, '$<key>[REDACTED]')
    .replaceAll(COOKIE, '$<key>[REDACTED]')
    .replaceAll(SECRET_QUOTED, '$<key>$<separator>[REDACTED]')
    .replaceAll(SECRET_PLAIN, '$<key>$<separator>[REDACTED]')
    .replaceAll(BEARER_TOKEN, 'Bearer [REDACTED]')
    .replaceAll(URL_PASSWORD, '$<prefix>[REDACTED]@')
    .replaceAll(EMAIL, '[EMAIL]');
}
