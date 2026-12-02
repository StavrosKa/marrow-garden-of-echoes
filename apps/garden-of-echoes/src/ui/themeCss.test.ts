// theme.css against the tokens of theme.ts (Req 24.2, 24.5). The test reads the stylesheet as text, so it runs under Node.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { theme, type ThemeToken } from './theme';

const CSS = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const CSS_NO_COMMENTS = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

/** The fixed map from each colour property to the token it takes (design section 8, art-and-motion.md). */
const COLOUR_TOKENS: Record<string, ThemeToken> = {
  '--marrow-color-bg': 'night',
  '--marrow-color-surface': 'night',
  '--marrow-color-surface-2': 'night2',
  '--marrow-color-text': 'bone',
  '--marrow-color-text-muted': 'boneMuted',
  '--marrow-color-accent': 'lanternWarm',
  '--marrow-color-accent-text': 'night',
  '--marrow-color-focus': 'lanternGlow',
  '--marrow-color-aura': 'lanternWarm',
  '--marrow-color-progress': 'lanternWarm',
};

/** The colour properties that take a token at an alpha (art-and-motion.md, "Interface tokens"). */
const ALPHA_TOKENS: Record<string, { token: ThemeToken; alpha: number }> = {
  '--marrow-color-border': { token: 'lanternWarm', alpha: 0.35 },
  '--marrow-color-progress-track': { token: 'bone', alpha: 0.25 },
  '--marrow-color-scrim': { token: 'night', alpha: 0.6 },
};

/** A token at an alpha as the rgba() the stylesheet writes. */
function rgbaOf(token: ThemeToken, alpha: number): string {
  const hex = theme[token].slice(1);
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const FONT_STACKS: Record<string, string> = {
  '--marrow-font-title': "'Cormorant Garamond', Georgia, 'Times New Roman', serif",
  '--marrow-font-ui': "'Atkinson Hyperlegible', 'Segoe UI', system-ui, sans-serif",
};

/** The declarations of the .garden-theme rule, as a map from property to value. */
function declarations(): Map<string, string> {
  const block = /\.garden-theme\s*\{([^}]*)\}/.exec(CSS_NO_COMMENTS)?.[1] ?? '';
  const map = new Map<string, string>();
  for (const line of block.split(';')) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    map.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
  }
  return map;
}

describe('theme.css and the tokens of theme.ts', () => {
  it('takes every colour from its token, value for value', () => {
    const values = declarations();
    for (const [property, token] of Object.entries(COLOUR_TOKENS)) {
      expect(values.get(property), property).toBe(theme[token].toUpperCase());
    }
  });

  it('gives the border, the progress track and the scrim their token at the alpha of the steering', () => {
    const values = declarations();
    for (const [property, { token, alpha }] of Object.entries(ALPHA_TOKENS)) {
      expect(values.get(property), property).toBe(rgbaOf(token, alpha));
    }
  });

  it('gives the fonts the self-hosted families, each before its fallback stack of art-and-motion.md', () => {
    const values = declarations();
    for (const [property, stack] of Object.entries(FONT_STACKS)) {
      expect(values.get(property), property).toBe(stack);
    }
  });

  it('declares no colour property that the tokens do not cover', () => {
    const declared = [...declarations().keys()].filter((name) => name.startsWith('--marrow-color-'));
    expect(declared.sort()).toEqual([...Object.keys(COLOUR_TOKENS), ...Object.keys(ALPHA_TOKENS)].sort());
  });

  it('sets its values on .garden-theme only, never on :root', () => {
    expect(CSS_NO_COMMENTS).not.toMatch(/:root/);
  });
});

describe('the focus ring (Req 24.2)', () => {
  it('no rule in theme.css removes an outline', () => {
    expect(CSS_NO_COMMENTS).not.toMatch(/outline\s*:\s*(none|0)\b/i);
    expect(CSS_NO_COMMENTS).not.toMatch(/outline-style\s*:\s*none/i);
    expect(CSS_NO_COMMENTS).not.toMatch(/outline-width\s*:\s*0/i);
  });
});
