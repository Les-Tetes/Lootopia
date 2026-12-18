import { readFileSync } from 'node:fs';

import { describe, expect, it } from '@jest/globals';

// Jest runs from the repository root.
const css = readFileSync('apps/web/src/index.css', 'utf8');
const tokens = new Map<string, string>(
  Array.from(css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})/gi), (match): [string, string] => [
    match[1] ?? '',
    match[2] ?? '',
  ]),
);

function luminance(name: string): number {
  const hex = tokens.get(name);
  if (hex === undefined) {
    throw new Error(`Missing colour token ${name}`);
  }
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const lighter = Math.max(luminance(first), luminance(second));
  const darker = Math.min(luminance(first), luminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

// [text token, background token]: WCAG 2.1 AA, 4.5:1 for text (1.4.3).
const textPairs: [string, string][] = [
  ['foreground', 'background'],
  ['foreground', 'surface'],
  ['foreground', 'muted'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'surface'],
  ['muted-foreground', 'muted'],
  ['primary-foreground', 'primary'],
  ['accept-foreground', 'accept'],
  ['refuse-foreground', 'refuse'],
  ['refuse', 'background'],
  ['refuse', 'surface'],
  ['nav-foreground', 'nav'],
  ['nav-foreground', 'nav-hover'],
  ['muted', 'nav'],
  ['primary', 'nav'],
  ['accent', 'background'],
  ['accent', 'surface'],
];

// [component colour, background token]: 3:1 for borders, focus ring and active controls (1.4.11).
const componentPairs: [string, string][] = [
  ['border', 'background'],
  ['border', 'surface'],
  ['ring', 'background'],
  ['ring', 'surface'],
  ['refuse', 'surface'],
  ['nav-foreground', 'nav'],
  ['primary', 'nav'],
];

describe('design tokens', () => {
  it.each(textPairs)('text %s on %s reaches 4.5:1', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(componentPairs)('component colour %s on %s reaches 3:1', (colour, background) => {
    expect(contrast(colour, background)).toBeGreaterThanOrEqual(3);
  });
});
