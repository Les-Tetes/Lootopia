// Masks personal data and secrets in a text before it is logged (cahier § 8.3 « Journaux », A09):
// passwords, tokens and e-mail addresses never reach the logs in clear.

// `Authorization: Bearer ...`, `Basic ...` or `Digest username="...", response="..."`: whatever the scheme, the
// unquoted value goes up to the end of the line (a quoted value is handled by SECRET_QUOTED below).
const AUTHORIZATION_CREDENTIALS = /(?<key>authorization["']?\s*[:=][ \t]*)(?!["'])\S[^\r\n]*/giu;
// `Cookie: a=1; b=2` or `cookies: { sid: '...' }`: a header holds several cookies (spaces and semicolons), so
// everything up to the end of the line goes.
const COOKIE = /\b(?<key>\w{0,64}cookies?["']?\s*[:=][ \t]*)\S[^\r\n]*/giu;
// `password=...`, `"accessToken": "..."`: the key stays, the value goes. A quoted value goes up to its closing
// quote (an escaped quote does not close it); otherwise the value goes up to the next space (a few characters
// too many rather than too few). The quoted form is replaced first. The key may hold the keyword inside a longer
// name (`accessToken`, `passwordHash`, `refresh_token_hash`); the lengths are capped to keep the time linear.
// The quote before the separator may be escaped (`{\"password\":\"x\"}`, JSON inside a string).
const SECRET_KEY =
  '\\b(?<key>\\w{0,64}(?:password|passwd|passphrase|pwd|token|secret|authorization|credential|api[-_]?key)\\w{0,64})(?<separator>\\\\?["\']?\\s*[:=]\\s*)';
const SECRET_QUOTED = new RegExp(
  `${SECRET_KEY}(?:"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')`,
  'giu',
);
const SECRET_PLAIN = new RegExp(`${SECRET_KEY}(?!\\[REDACTED\\])\\S+`, 'giu');
// A bearer token written without its key, such as `Bearer eyJhbGciOi...`.
const BEARER_TOKEN = /\bbearer [\w.~+/-]{16,}=*/giu;
// Basic credentials written without their key: `Basic ` (capital B) and base64 (`user:password` encoded). The
// base64 must hold a capital letter, a digit, `+` or `/` after its first character, so `Basic Authentication` stays.
const BASIC_CREDENTIALS =
  /\bBasic (?=[A-Za-z0-9+/][a-z]*[A-Z0-9+/])[A-Za-z0-9+/]{8,}={0,2}(?![\w+/=])/gu;
// A JSON Web Token written without its key: three base64url parts, the first two starting with `eyJ` (`{"`).
const JSON_WEB_TOKEN = /\beyJ[\w-]{1,4096}\.eyJ[\w-]{1,8192}\.[\w-]{0,4096}/gu;
// The password of a URL such as postgresql://user:password@host/database. The lengths are capped: without
// a cap, a long line of `//a:` repeated makes every start scan to the end of the line (quadratic time). The user
// may be empty (`redis://:password@host`).
const URL_PASSWORD = /(?<prefix>\/\/[^\s:/@]{0,256}:)[^\s@]{1,1024}@/gu;
// GPS coordinates of a player (`lat=48.85`, `"longitude": 2.35`, `coordinates: [2.35, 48.85]`): the key stays.
const COORDINATE =
  /\b(?<key>lat|lng|lon|latitude|longitude)(?<separator>["']?\s*[:=]\s*)-?\d[\d.]*/giu;
const COORDINATE_LIST = /\b(?<key>coordinates)(?<separator>["']?\s*[:=]\s*)\[[^\]\r\n]{0,256}\]/giu;
// A word, an @ and a domain made of dot-separated labels whose last label starts with a letter: `163.com` is a
// domain, `core@12.6.0` (a version) is not.
const EMAIL =
  /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}][\p{L}\p{N}.-]*\.\p{L}[\p{L}\p{N}-]*/gu;

export function redactSensitiveText(text: string): string {
  return text
    .replaceAll(AUTHORIZATION_CREDENTIALS, '$<key>[REDACTED]')
    .replaceAll(COOKIE, '$<key>[REDACTED]')
    .replaceAll(SECRET_QUOTED, '$<key>$<separator>[REDACTED]')
    .replaceAll(SECRET_PLAIN, '$<key>$<separator>[REDACTED]')
    .replaceAll(BEARER_TOKEN, 'Bearer [REDACTED]')
    .replaceAll(BASIC_CREDENTIALS, 'Basic [REDACTED]')
    .replaceAll(JSON_WEB_TOKEN, '[REDACTED]')
    .replaceAll(URL_PASSWORD, '$<prefix>[REDACTED]@')
    .replaceAll(COORDINATE, '$<key>$<separator>[REDACTED]')
    .replaceAll(COORDINATE_LIST, '$<key>$<separator>[REDACTED]')
    .replaceAll(EMAIL, '[EMAIL]');
}
