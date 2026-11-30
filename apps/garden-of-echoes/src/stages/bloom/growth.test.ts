import { describe, expect, it } from 'vitest';
import { growthOf } from './growth';
import { createBloom, stepBloom } from './rules';
import { BLOOM_TUNING, GENTLE_GROW_SCALE } from './tuning';

const { growMs, reducedFadeMs } = BLOOM_TUNING;

describe('plant growth (stages/bloom/growth.ts)', () => {
  it('4.7: Full grows the stem over growMs, with the plant fully opaque', () => {
    expect(growthOf(1000, 1000, 'full')).toEqual({ grow: 0, alpha: 1 });
    expect(growthOf(1000, 1000 + growMs / 2, 'full')).toEqual({ grow: 0.5, alpha: 1 });
    expect(growthOf(1000, 1000 + growMs * 3, 'full')).toEqual({ grow: 1, alpha: 1 });
  });

  it('10.4: Gentle grows over growMs x1.3', () => {
    const gentle = growMs * GENTLE_GROW_SCALE;
    expect(growthOf(0, gentle / 2, 'gentle').grow).toBeCloseTo(0.5, 10);
    expect(growthOf(0, gentle, 'gentle').grow).toBe(1);
    expect(growthOf(0, growMs, 'gentle').grow).toBeLessThan(1);
  });

  it('10.4: Reduced draws the whole plant and fades it in over reducedFadeMs', () => {
    expect(growthOf(0, 0, 'reduced')).toEqual({ grow: 1, alpha: 0 });
    expect(growthOf(0, reducedFadeMs / 2, 'reduced')).toEqual({ grow: 1, alpha: 0.5 });
    expect(growthOf(0, reducedFadeMs, 'reduced')).toEqual({ grow: 1, alpha: 1 });
  });

  it('4.7: a loaded plant is full', () => {
    for (const motion of ['full', 'gentle', 'reduced'] as const) expect(growthOf(null, 0, motion)).toEqual({ grow: 1, alpha: 1 });
  });

  it('7.6: growth stops while suspended, because the stage clock of the rule stops', () => {
    const s = createBloom({ strokes: [{ points: [[0.1, 0.1], [0.6, 0.6]], seed: 1, colour: 'bloomPink' }] });
    const born = { ...s, bornAtMs: [100] };
    const paused = stepBloom(born, { selected: [], drawing: null, suspended: true, dtMs: 500 }).state;
    expect(growthOf(100, paused.clockMs, 'full')).toEqual(growthOf(100, born.clockMs, 'full'));
  });
});
