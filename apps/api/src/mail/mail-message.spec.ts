import { describe, expect, it } from '@jest/globals';

import { escapeHtml, htmlLayout } from './mail-message';

describe('escapeHtml', () => {
  it('escapes the characters that have a meaning in HTML', () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;',
    );
  });
});

describe('htmlLayout', () => {
  it('builds a French HTML document around the body, with an escaped title', () => {
    const html = htmlLayout('Bienvenue <Camille>', '<p>Bonjour</p>');

    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('<title>Bienvenue &lt;Camille&gt;</title>');
    expect(html).toContain('<p>Bonjour</p>');
    expect(html).toContain('L’équipe Lootopia');
  });
});
