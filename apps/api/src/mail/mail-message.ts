// An e-mail ready to send: French content, always with a plain text version next to the HTML one.
export interface MailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

// Content of an e-mail, before the recipient is known.
export type MailContent = Omit<MailMessage, 'to'>;

const HTML_ESCAPES: ReadonlyMap<string, string> = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
]);

// Every value placed in an HTML template goes through this function (a pseudo may contain "<script>").
export function escapeHtml(value: string): string {
  return value.replaceAll(/[&<>"']/gu, (character) => HTML_ESCAPES.get(character) ?? character);
}

// Wraps the body of an e-mail in the common French HTML layout.
export function htmlLayout(title: string, bodyHtml: string): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="fr">',
    `<head><meta charset="utf-8"><title>${  escapeHtml(title)  }</title></head>`,
    '<body style="font-family: sans-serif; line-height: 1.5;">',
    bodyHtml,
    '<p>L’équipe Lootopia</p>',
    '</body>',
    '</html>',
  ].join('\n');
}
