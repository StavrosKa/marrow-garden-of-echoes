import { describe, expect, it } from 'vitest';
import { TUNING } from 'marrow/core';
import { BLOOM_TUNING, validateBloomTuning, type BloomTuning } from './tuning';

/** The shipped values with some fields replaced. */
const withPatch = (patch: Partial<BloomTuning>): BloomTuning => ({ ...BLOOM_TUNING, ...patch });
const EASE = TUNING.uiMinLightEaseMs;
const problemsOf = (patch: Partial<BloomTuning>): string => validateBloomTuning(withPatch(patch), EASE).join('\n');

describe('bloom tuning (stages/bloom/tuning.ts)', () => {
  it('tuning shipped valid', () => {
    expect(validateBloomTuning(BLOOM_TUNING, EASE)).toEqual([]);
  });

  it('keeps the limits of Prompt 5A: 20 strokes and 128 points', () => {
    expect(BLOOM_TUNING.maxStrokes).toBe(20);
    expect(BLOOM_TUNING.maxPoints).toBe(128);
  });

  it('10.4: the Reduced fade lasts at least the steering minimum for a light change', () => {
    expect(BLOOM_TUNING.reducedFadeMs).toBeGreaterThanOrEqual(EASE);
    expect(problemsOf({ reducedFadeMs: EASE - 1 })).toContain('reducedFadeMs must be at least uiMinLightEaseMs');
  });

  it('4.4: rejects a margin that a leaf or a bloom could outgrow', () => {
    expect(problemsOf({ plantMargin: BLOOM_TUNING.leafLengthMax })).toContain('plantMargin must be larger');
    expect(problemsOf({ plantMargin: BLOOM_TUNING.bloomRadiusMax })).toContain('plantMargin must be larger');
  });

  it('rejects limits that are not whole numbers, and ranges that are upside down', () => {
    expect(problemsOf({ maxPoints: 1 })).toContain('maxPoints must be a whole number');
    expect(problemsOf({ maxStrokes: 2.5 })).toContain('maxStrokes must be a whole number');
    expect(problemsOf({ maxRawPoints: 0 })).toContain('maxRawPoints must be a whole number');
    expect(problemsOf({ leafLengthMax: BLOOM_TUNING.leafLengthMin / 2 })).toContain('leafLengthMax must be at least');
    expect(problemsOf({ bloomRadiusMax: BLOOM_TUNING.bloomRadiusMin / 2 })).toContain('bloomRadiusMax must be at least');
    expect(problemsOf({ minPointDistance: Number.NaN })).toContain('minPointDistance must be a positive');
  });
});
