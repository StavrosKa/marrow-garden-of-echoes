// The will-o'-the-wisp pointer (art-and-theme Req 5.6): a core, a halo and a short fading trail per valid pointer, and no trail
// in Reduced motion.
import type { PointerInput } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { theme } from './theme';
import { NO_TRAILS, stepWispTrails, WISP_TRAIL_POINTS, wispItems, type WispTrails } from './wisp';

const ASPECT = 16 / 9;
const at = (x: number, y = 0.5): PointerInput => ({ wrist: 'right', valid: true, pos: { x, y } });

/** The trails after a hand moved through these x positions, one per frame. */
function moved(xs: readonly number[], motion: 'full' | 'gentle' | 'reduced' = 'full'): WispTrails {
  return xs.reduce<WispTrails>((trails, x) => stepWispTrails(trails, [at(x)], motion), NO_TRAILS);
}

describe('the wisp pointer (art-and-theme Req 5.6)', () => {
  it('keeps the last positions of each valid pointer, newest last, and no more than WISP_TRAIL_POINTS', () => {
    const trails = moved([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
    expect(trails.get('right')?.map((p) => p.x)).toEqual([0.3, 0.4, 0.5, 0.6, 0.7]);
    expect(trails.get('right')).toHaveLength(WISP_TRAIL_POINTS);
  });

  it('a valid pointer is a halo and a core over its trail, the trail fainter the older it is', () => {
    const items = wispItems([at(0.7)], moved([0.3, 0.4, 0.5, 0.6, 0.7]), ASPECT);
    const trail = items.filter((item) => item.attributes['data-wisp-trail'] === 'right');
    expect(trail).toHaveLength(WISP_TRAIL_POINTS - 1);
    const alpha = (background: string | undefined) => Number(/,\s*([\d.]+)\)$/.exec(background ?? '')?.[1]);
    const alphas = trail.map((item) => alpha(item.style.background));
    expect(alphas).toEqual([...alphas].sort((a, b) => a - b));
    expect(items.at(-2)?.attributes['data-wisp']).toBe('right');
    expect(items.at(-1)?.attributes['data-wisp-core']).toBe('right');
    expect(items.at(-1)?.style['box-shadow']).toBe(`0 0 0 1px ${theme.night}`);
    expect(items.at(-1)?.style.background).toBe(theme.bone);
  });

  it('Reduced motion keeps no trail: the wisp is its halo and core only', () => {
    const trails = moved([0.3, 0.4, 0.5, 0.6, 0.7], 'reduced');
    expect(trails.size).toBe(0);
    const items = wispItems([at(0.7)], trails, ASPECT);
    expect(items.map((item) => item.key)).toEqual(['wisp-right', 'wisp-right-core']);
  });

  it('a pointer that is not valid has no wisp, and loses its trail, so a returning hand starts a new one', () => {
    const lost = stepWispTrails(moved([0.3, 0.4]), [{ wrist: 'right', valid: false }], 'full');
    expect(lost.size).toBe(0);
    expect(wispItems([{ wrist: 'right', valid: false }], lost, ASPECT)).toEqual([]);
  });

  it('two hands have a wisp each', () => {
    const left: PointerInput = { wrist: 'left', valid: true, pos: { x: 0.4, y: 0.5 } };
    const trails = stepWispTrails(NO_TRAILS, [left, at(1.2)], 'full');
    const wisps = wispItems([left, at(1.2)], trails, ASPECT).filter((item) => item.attributes['data-wisp'] !== undefined);
    expect(wisps.map((item) => item.attributes['data-wisp'])).toEqual(['left', 'right']);
  });
});
