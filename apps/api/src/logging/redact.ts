// Masks personal data and secrets in a text before it is logged (cahier § 8.3 « Journaux », A09):
// passwords, tokens and e-mail addresses never reach the logs in clear.

// `Bearer <token>` or `Basic <credentials>`, wherever it appears (an Authorization header).
const AUTHORIZATION_CREDENTIALS = /\b(?<scheme>bearer|basic)\s+\S+/giu;
// `password=...`, `"accessToken": "..."`: the key stays, the value up to the next space goes
// (a few characters too many rather than one too few).
const SECRET_PAIR =
  /(?<key>password|passwd|token|secret|authorization|cookie)(?<separator>["']?\s*[:=]\s*)\S+/giu;
// An address is a word, an @ and a domain with at least one dot.
const EMAIL = /\b[\w.%+-]+@[\w-]+\.[\w.-]+/gu;

export function redactSensitiveText(text: string): string {
  return text
    .replaceAll(AUTHORIZATION_CREDENTIALS, '$<scheme> [REDACTED]')
    .replaceAll(SECRET_PAIR, '$<key>$<separator>[REDACTED]')
    .replaceAll(EMAIL, '[EMAIL]');
}
