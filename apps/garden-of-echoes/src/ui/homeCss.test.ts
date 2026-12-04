// The stylesheet of the themed Home (art-and-theme Req 5.8): the title's colour and outline, and the motion that only runs when
// the system does not ask for reduced motion. The test reads the file as text, so it runs under Node.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, WCAG_TEXT_MIN_RATIO } from './contrast';
import { theme } from './theme';

const CSS = readFileSync(new URL('./setup.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('the stylesheet of the themed Home (art-and-theme Req 5.8)', () => {
  it('the title is lanternWarm with a night outline, and the pair reaches the WCAG text minimum', () => {
    const title = /\.garden-home__title\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    expect(title).toMatch(/color:\s*var\(--marrow-color-accent\)/);
    expect(title).toMatch(/-webkit-text-stroke:\s*[\d.]+em var\(--marrow-color-bg\)/);
    expect(contrastRatio(theme.lanternWarm, theme.night)).toBeGreaterThanOrEqual(WCAG_TEXT_MIN_RATIO);
  });

  it('every animation of Home runs only under prefers-reduced-motion: no-preference, so Reduced motion has no zoom and no entry', () => {
    const media = /@media \(prefers-reduced-motion: no-preference\)\s*\{([\s\S]*?\}\s*)\}/.exec(CSS);
    expect(media).not.toBeNull();
    const inside = media?.[1] ?? '';
    for (const name of ['garden-home-breathe', 'garden-home-drop-in', 'garden-home-rise-in', 'garden-home-tick', 'garden-home-bob']) expect(inside).toContain(name);
    const outside = CSS.replace(media?.[0] ?? '', '');
    expect(outside).not.toMatch(/animation\s*:/);
  });

  it('the breathing zoom runs from 1.02 to 1.08 over 30 s, back and forth', () => {
    expect(CSS).toMatch(/garden-home-breathe 30s ease-in-out infinite alternate/);
    const keyframes = /@keyframes garden-home-breathe\s*\{([\s\S]*?\}\s*)\}/.exec(CSS)?.[1] ?? '';
    expect(keyframes).toMatch(/from\s*\{\s*transform:\s*scale\(1\.02\)/);
    expect(keyframes).toMatch(/to\s*\{\s*transform:\s*scale\(1\.08\)/);
  });
});
