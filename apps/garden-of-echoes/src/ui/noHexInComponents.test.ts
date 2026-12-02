// No component file holds a hex colour (art-and-theme Req 5.2): the screens and the stage take every colour from the tokens
// of theme.ts, so the theme changes in one place. The stylesheets are checked against the tokens by themeCss and setupCss.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('./', import.meta.url);
const FILES = readdirSync(DIR).filter((name) => /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'theme.ts');

describe('no hex colour in a component (art-and-theme Req 5.2)', () => {
  it('no file of ui/ other than theme.ts writes a #RRGGBB colour', () => {
    expect(FILES.length).toBeGreaterThan(10);
    for (const name of FILES) {
      const source = readFileSync(new URL(name, DIR), 'utf8');
      expect(source.match(/#[0-9a-fA-F]{6}\b/g), name).toBeNull();
    }
  });
});
