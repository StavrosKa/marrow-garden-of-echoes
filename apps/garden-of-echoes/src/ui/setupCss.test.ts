// The setup stylesheet (requirements 24.1, 24.3; art-and-theme Req 5.3, 5.4). The test reads the file as text, so it runs
// under Node. A rule may list several selectors (the app's class and marrow's), so a rule is found by one of its selectors.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(new URL('./setup.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The bodies of every rule whose selector list contains `selector` exactly. */
function rulesFor(selector: string): string {
  const bodies: string[] = [];
  for (const match of CSS.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selectors = (match[1] ?? '').split(',').map((part) => part.trim());
    if (selectors.includes(selector)) bodies.push(match[2] ?? '');
  }
  return bodies.join('\n');
}

describe('setup stylesheet (requirements 24.1, 24.3)', () => {
  it('the stage buttons sit in one row on the left, never wrapped, in glass at 80% opacity (owner, 2026-12-03)', () => {
    const row = rulesFor('.garden-toolbar');
    expect(row).toMatch(/left:\s*0\.75rem/);
    expect(row).toMatch(/flex-wrap:\s*nowrap/);
    expect(rulesFor('.garden-toolbar > .garden-keys')).toMatch(/flex-wrap:\s*nowrap/);
    const button = rulesFor('.garden-toolbar .garden-button');
    expect(button).toMatch(/background:\s*color-mix\(in srgb, var\(--marrow-color-surface-2\) 80%, transparent\)/);
    expect(button).toMatch(/white-space:\s*nowrap/);
    expect(button).toMatch(/min-height:\s*2\.75rem/);
  });

  it('24.1, 5.4: every button class shows the focus ring: 3 px of the focus colour outside a 2 px night gap', () => {
    for (const selector of ['.garden-button:focus-visible', '.garden-theme .marrow-button:focus-visible']) {
      const rule = rulesFor(selector);
      expect(rule, selector).toMatch(/outline:\s*3px solid var\(--marrow-color-focus\)/);
      expect(rule, selector).toMatch(/outline-offset:\s*2px/);
      expect(rule, selector).toMatch(/box-shadow:\s*0 0 0 2px var\(--marrow-color-bg\)/);
    }
  });

  it('24.3, 5.4: the button text is 18 px (1.125rem), above the 16 px minimum', () => {
    for (const selector of ['.garden-button', '.garden-theme .marrow-button']) {
      expect(rulesFor(selector), selector).toMatch(/font-size:\s*1\.125rem/);
    }
  });

  it('5.4: a secondary button is night2 with a lanternWarm border, a primary button lanternWarm with night text', () => {
    const secondary = rulesFor('.garden-button');
    expect(secondary).toMatch(/background:\s*var\(--marrow-color-surface-2\)/);
    expect(secondary).toMatch(/border:\s*1px solid var\(--marrow-color-accent\)/);
    const primary = rulesFor('.garden-button--primary');
    expect(primary).toMatch(/background:\s*var\(--marrow-color-accent\)/);
    expect(primary).toMatch(/color:\s*var\(--marrow-color-accent-text\)/);
  });

  it('5.3: every panel is night with the 35% border, radius 16 px and a lanternWarm glow', () => {
    for (const selector of ['.garden-panel', '.garden-setup', '.garden-no-slot', '.garden-theme .marrow-panel']) {
      const rule = rulesFor(selector);
      expect(rule, selector).toMatch(/background:\s*var\(--marrow-color-surface\)/);
      expect(rule, selector).toMatch(/border:\s*1px solid var\(--marrow-color-border\)/);
      expect(rule, selector).toMatch(/border-radius:\s*1rem/);
      expect(rule, selector).toMatch(/box-shadow:[^;]*rgba\(240, 168, 64,/);
    }
  });

  it('no rule removes an outline', () => {
    expect(CSS).not.toMatch(/outline\s*:\s*(none|0)\b/i);
  });
});
