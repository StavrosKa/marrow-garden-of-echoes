import { describe, expect, it } from 'vitest';
import { TUNING } from 'marrow/core';
import { HALL_TUNING, validateHallTuning, type HallTuning } from './tuning';

/** The shipped values with some fields replaced. */
const withPatch = (patch: Partial<HallTuning>): HallTuning => ({ ...HALL_TUNING, ...patch });
const EASE = TUNING.uiMinLightEaseMs;

describe('hall tuning (stages/whisper-hall/tuning.ts)', () => {
  it('tuning shipped valid', () => {
    expect(validateHallTuning(HALL_TUNING, EASE)).toEqual([]);
  });

  it('8.2 8.3: the candles and the warmth ease at least as long as the steering minimum', () => {
    expect(HALL_TUNING.candleEaseMs).toBeGreaterThanOrEqual(EASE);
    expect(HALL_TUNING.warmthEaseMs).toBeGreaterThanOrEqual(EASE);
    expect(validateHallTuning(withPatch({ candleEaseMs: EASE - 1 }), EASE).join('\n')).toContain('candleEaseMs must be at least uiMinLightEaseMs');
    expect(validateHallTuning(withPatch({ warmthEaseMs: EASE - 1 }), EASE).join('\n')).toContain('warmthEaseMs must be at least uiMinLightEaseMs');
  });

  it('rejects a celebration shorter than one candle', () => {
    const problems = validateHallTuning(withPatch({ celebrateMs: HALL_TUNING.candleEaseMs - 1 }), EASE);
    expect(problems.join('\n')).toContain('celebrateMs must be at least candleEaseMs');
  });

  it('rejects a head scale outside 0 to 1, and a negative tail', () => {
    expect(validateHallTuning(withPatch({ hallHeadScale: 1.5 }), EASE).join('\n')).toContain('hallHeadScale must be a number from 0 to 1');
    expect(validateHallTuning(withPatch({ echoTailMs: -1 }), EASE).join('\n')).toContain('echoTailMs must be a finite number');
  });

  it('3.2: the hall head scale is the 0.6 of steering 8', () => {
    expect(HALL_TUNING.hallHeadScale).toBe(0.6);
  });

  it('rejects a value that is not finite', () => {
    expect(validateHallTuning(withPatch({ celebrateMs: Number.NaN }), EASE).join('\n')).toContain('celebrateMs must be a positive, finite number');
  });
});
