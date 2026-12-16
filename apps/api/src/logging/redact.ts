// Masks personal data and secrets in a text before it is logged (cahier § 8.3 « Journaux », A09):
// passwords, tokens and e-mail addresses never reach the logs in clear.

// `Authorization: Bearer ...` or `Basic ...`: the scheme and its credentials go together.
const AUTHORIZATION_CREDENTIALS = /(?<key>authorization["']?\s*[:=]\s*)(?:bearer|basic) \S+/giu;
// `password=...`, `"accessToken": "..."`: the key stays, the value goes, up to its closing quote, or
// else up to the next space (a few characters too many rather than too few).
const SECRET_PAIR =
  /(?<key>password|passwd|token|secret|authorization|cookie)(?<separator>["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|\S+)/giu;
// A bearer token written without its key, such as `Bearer eyJhbGciOi...`.
const BEARER_TOKEN = /\bbearer [\w.~+/-]{16,}=*/giu;
// The password of a URL such as postgresql://user:password@host/database.
const URL_PASSWORD = /(?<prefix>\/\/[^\s:/@]+:)[^\s@]+@/gu;
// A word, an @ and a domain that starts with a letter and holds a dot (not `core@12.6.0`).
const EMAIL = /(?<![\p{L}\p{N}.%+-])[\p{L}\p{N}.%+-]+@\p{L}[\p{L}\p{N}-]*\.[\p{L}\p{N}.-]+/gu;

export function redactSensitiveText(text: string): string {
  return text
    .replaceAll(AUTHORIZATION_CREDENTIALS, '$<key>[REDACTED]')
    .replaceAll(SECRET_PAIR, '$<key>$<separator>[REDACTED]')
    .replaceAll(BEARER_TOKEN, 'Bearer [REDACTED]')
    .replaceAll(URL_PASSWORD, '$<prefix>[REDACTED]@')
    .replaceAll(EMAIL, '[EMAIL]');
}
