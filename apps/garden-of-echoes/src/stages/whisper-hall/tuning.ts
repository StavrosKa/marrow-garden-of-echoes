// The numbers of the hall (hall-level design 2.6, and the table "Tuning values introduced by this spec" in requirements.md).
// Each key carries one label, as in packages/marrow/src/core/tuning.ts:
//   tune: a starting value, adjusted after play.
//   rule: change only with the user's approval.
// The hall rules and the scene read these numbers from here and write no literal for them.

export interface HallTuning {
  readonly celebrateMs: number; // 1400 tune (hall-level design 2.6: after a round, long enough for the candles to ease in)
  readonly candleEaseMs: number; // 600 tune (hall-level design 2.6: one candle lights over this)
  readonly warmthEaseMs: number; // 1000 tune (hall-level design 2.6: the colour of the room moves over this)
  readonly echoTailMs: number; // 900 tune (hall-level design 2.8: the extra release of a hall note)
  readonly hallHeadScale: number; // 0.6 rule: change only with the user's approval (steering 8: hall head offsets x0.6)
}

export const HALL_TUNING: Readonly<HallTuning> = Object.freeze({
  celebrateMs: 1400, // tune
  candleEaseMs: 600, // tune
  warmthEaseMs: 1000, // tune
  echoTailMs: 900, // tune
  hallHeadScale: 0.6, // rule: change only with the user's approval
});

/**
 * One line per problem with the hall numbers, or an empty list. `uiMinLightEaseMs` is the steering minimum for a light
 * change: the candles and the warmth must ease at least that long, and the celebration must outlast one candle.
 */
export function validateHallTuning(t: HallTuning, uiMinLightEaseMs: number): string[] {
  const problems: string[] = [];
  for (const key of ['celebrateMs', 'candleEaseMs', 'warmthEaseMs'] as const) {
    if (!(Number.isFinite(t[key]) && t[key] > 0)) problems.push(`${key} must be a positive, finite number of milliseconds`);
  }
  if (!(Number.isFinite(t.echoTailMs) && t.echoTailMs >= 0)) problems.push('echoTailMs must be a finite number of milliseconds, not negative');
  for (const key of ['candleEaseMs', 'warmthEaseMs'] as const) {
    if (Number.isFinite(t[key]) && t[key] < uiMinLightEaseMs) problems.push(`${key} must be at least uiMinLightEaseMs, which is ${uiMinLightEaseMs}`);
  }
  if (t.celebrateMs < t.candleEaseMs) problems.push('celebrateMs must be at least candleEaseMs');
  if (!(Number.isFinite(t.hallHeadScale) && t.hallHeadScale >= 0 && t.hallHeadScale <= 1)) {
    problems.push('hallHeadScale must be a number from 0 to 1');
  }
  return problems;
}
