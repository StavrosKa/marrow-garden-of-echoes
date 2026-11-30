// The numbers of Bloom (bloom-garden design section 10, approved by the owner on 2026-11-30). Each key carries one label,
// as in packages/marrow/src/core/tuning.ts:
//   tune: a starting value, adjusted after play.
//   rule: change only with the user's approval.
// Lengths are in garden units: 0..1 across the drawing area. The Bloom code reads these numbers from here.

export interface BloomTuning {
  readonly maxStrokes: number; // 20 rule (Prompt 5A: at most 20 strokes in a garden)
  readonly maxPoints: number; // 128 rule (Prompt 5A: at most 128 points per stroke after simplification)
  readonly maxRawPoints: number; // 1024 tune (about 30 s of drawing at 30 fps; an open stroke closes here)
  readonly minPointDistance: number; // 0.005 tune (a point this close to the last one is not added)
  readonly simplifyEpsilon: number; // 0.004 tune (the first tolerance of the simplification)
  readonly leafSpacing: number; // 0.06 tune (arc length between leaves)
  readonly leafLengthMin: number; // 0.02 tune
  readonly leafLengthMax: number; // 0.035 tune
  readonly bloomRadiusMin: number; // 0.025 tune
  readonly bloomRadiusMax: number; // 0.045 tune
  readonly plantMargin: number; // 0.06 tune (how far a plant may reach outside the area; above every leaf and bloom size)
  readonly growMs: number; // 1200 tune (Full; Gentle uses x1.3)
  readonly reducedFadeMs: number; // 600 tune (Reduced: the plant fades in; at least the 300 ms light-change minimum)
}

export const BLOOM_TUNING: Readonly<BloomTuning> = Object.freeze({
  maxStrokes: 20, // rule
  maxPoints: 128, // rule
  maxRawPoints: 1024, // tune
  minPointDistance: 0.005, // tune
  simplifyEpsilon: 0.004, // tune
  leafSpacing: 0.06, // tune
  leafLengthMin: 0.02, // tune
  leafLengthMax: 0.035, // tune
  bloomRadiusMin: 0.025, // tune
  bloomRadiusMax: 0.045, // tune
  plantMargin: 0.06, // tune
  growMs: 1200, // tune
  reducedFadeMs: 600, // tune
});

/** Gentle motion stretches the growth by this factor (steering 8: Gentle durations x1.3). */
export const GENTLE_GROW_SCALE = 1.3;

const positive = (n: number): boolean => Number.isFinite(n) && n > 0;
const isWhole = (n: number, min: number): boolean => Number.isInteger(n) && n >= min;

/**
 * One line per problem with the Bloom numbers, or an empty list. `uiMinLightEaseMs` is the steering minimum for a light
 * change, which the Reduced fade must meet.
 */
export function validateBloomTuning(t: BloomTuning, uiMinLightEaseMs: number): string[] {
  const problems: string[] = [];
  if (!isWhole(t.maxStrokes, 1)) problems.push('maxStrokes must be a whole number of at least 1');
  if (!isWhole(t.maxPoints, 2)) problems.push('maxPoints must be a whole number of at least 2');
  if (!isWhole(t.maxRawPoints, 2)) problems.push('maxRawPoints must be a whole number of at least 2');
  for (const key of ['minPointDistance', 'simplifyEpsilon', 'leafSpacing', 'leafLengthMin', 'bloomRadiusMin', 'plantMargin', 'growMs', 'reducedFadeMs'] as const) {
    if (!positive(t[key])) problems.push(`${key} must be a positive, finite number`);
  }
  if (!(t.leafLengthMax >= t.leafLengthMin)) problems.push('leafLengthMax must be at least leafLengthMin');
  if (!(t.bloomRadiusMax >= t.bloomRadiusMin)) problems.push('bloomRadiusMax must be at least bloomRadiusMin');
  if (!(t.plantMargin > t.leafLengthMax && t.plantMargin > t.bloomRadiusMax)) {
    problems.push('plantMargin must be larger than leafLengthMax and bloomRadiusMax');
  }
  if (positive(t.reducedFadeMs) && t.reducedFadeMs < uiMinLightEaseMs) {
    problems.push(`reducedFadeMs must be at least uiMinLightEaseMs, which is ${uiMinLightEaseMs}`);
  }
  return problems;
}
