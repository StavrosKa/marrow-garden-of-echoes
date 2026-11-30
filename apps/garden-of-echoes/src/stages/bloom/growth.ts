// How far a plant has grown (bloom-garden design section 4, "Growth"; requirements 4.7, 10.4). Pure. A plant made in this
// session grows from the stage time its stroke closed, on the stage clock of the rule, so Pause and the tracking hold freeze
// it. Full grows the stem over growMs, Gentle over growMs x1.3, and Reduced draws the whole plant and fades it in over
// reducedFadeMs instead. A loaded plant (born null) is shown fully grown.
import type { MotionLevel } from 'marrow/core';
import { BLOOM_TUNING, GENTLE_GROW_SCALE, type BloomTuning } from './tuning';

export interface Growth {
  /** The share of the stem drawn, 0 to 1. */
  readonly grow: number;
  /** The plant's opacity, 0 to 1. */
  readonly alpha: number;
}

const clamp01 = (value: number): number => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1);

export function growthOf(
  bornAtMs: number | null,
  clockMs: number,
  motion: MotionLevel,
  tuning: Pick<BloomTuning, 'growMs' | 'reducedFadeMs'> = BLOOM_TUNING,
): Growth {
  if (bornAtMs === null) return { grow: 1, alpha: 1 };
  const age = clockMs - bornAtMs;
  if (motion === 'reduced') return { grow: 1, alpha: clamp01(age / tuning.reducedFadeMs) };
  const length = motion === 'gentle' ? tuning.growMs * GENTLE_GROW_SCALE : tuning.growMs;
  return { grow: clamp01(age / length), alpha: 1 };
}
