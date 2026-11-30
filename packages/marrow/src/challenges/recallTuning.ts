// The numbers of the recall round (level-2 design section 2.1, and the table "Tuning values introduced by this
// spec" in requirements.md). Each key carries one label, as in packages/marrow/src/core/tuning.ts:
//   tune: a starting value, adjusted with a real camera.
//   rule: change only with the user's approval.
// The recall logic reads these numbers from here and writes no literal for them.
import type { MotionLevel } from '../core';

export interface RecallTuning {
  readonly itemMs: number; // 800 tune (level-2 requirements 4.4: about 0.8 s per item)
  readonly itemGentleMs: number; // 1000 tune (level-2 requirements table)
  readonly gapMs: number; // 300 tune (level-2 requirements 4.4: a short gap)
  readonly gapGentleMs: number; // 400 tune (level-2 requirements table)
  readonly leadInMs: number; // 600 tune (level-2 design 2.1: before the first item and after a mistake)
  readonly leadInGentleMs: number; // 800 tune (level-2 requirements table)
  readonly offerHelpAfterMistakes: number; // 2 rule: change only with the user's approval (level-2 requirements 7.2)
  readonly helpStepAfterMistakes: number; // 3 rule: change only with the user's approval (level-2 requirements 7.3)
  readonly minLength: number; // 2 rule: change only with the user's approval (level-2 design 2.2: no sequence is shortened below this)
}

export const RECALL_TUNING: Readonly<RecallTuning> = Object.freeze({
  itemMs: 800, // tune
  itemGentleMs: 1000, // tune
  gapMs: 300, // tune
  gapGentleMs: 400, // tune
  leadInMs: 600, // tune
  leadInGentleMs: 800, // tune
  offerHelpAfterMistakes: 2, // rule: change only with the user's approval
  helpStepAfterMistakes: 3, // rule: change only with the user's approval
  minLength: 2, // rule: change only with the user's approval
});

/** The values of one round, in milliseconds or counts, for a motion level. */
export interface RecallWindows {
  readonly itemMs: number;
  readonly gapMs: number;
  readonly leadInMs: number;
  readonly offerAfter: number;
  readonly helpAfter: number;
  readonly minLength: number;
}

/** The windows for a motion level. Reduced motion uses the Gentle values (level-2 requirements, tuning table). */
export function recallWindowsFor(motion: MotionLevel, t: RecallTuning = RECALL_TUNING): RecallWindows {
  const gentle = motion !== 'full';
  return {
    itemMs: gentle ? t.itemGentleMs : t.itemMs,
    gapMs: gentle ? t.gapGentleMs : t.gapMs,
    leadInMs: gentle ? t.leadInGentleMs : t.leadInMs,
    offerAfter: t.offerHelpAfterMistakes,
    helpAfter: t.helpStepAfterMistakes,
    minLength: t.minLength,
  };
}

const POSITIVE_KEYS = ['itemMs', 'itemGentleMs', 'leadInMs', 'leadInGentleMs'] as const;
const COUNT_KEYS = ['offerHelpAfterMistakes', 'helpStepAfterMistakes', 'minLength'] as const;

const isWhole = (value: number): boolean => Number.isFinite(value) && Number.isInteger(value) && value >= 1;

/**
 * One line per problem with the recall numbers, or an empty list. `uiMinLightEaseMs` is the steering minimum for a
 * light change: an item must last twice that, so its cue rises and falls eased and never strobes.
 */
export function validateRecallTuning(t: RecallTuning, uiMinLightEaseMs: number): string[] {
  const problems: string[] = [];
  for (const key of POSITIVE_KEYS) {
    if (!(Number.isFinite(t[key]) && t[key] > 0)) problems.push(`${key} must be a positive, finite number of milliseconds`);
  }
  for (const key of ['gapMs', 'gapGentleMs'] as const) {
    if (!(Number.isFinite(t[key]) && t[key] >= 0)) problems.push(`${key} must be a finite number of milliseconds, not negative`);
  }
  for (const key of COUNT_KEYS) {
    if (!isWhole(t[key])) problems.push(`${key} must be a whole number of at least 1`);
  }
  const floor = uiMinLightEaseMs + uiMinLightEaseMs;
  for (const key of ['itemMs', 'itemGentleMs'] as const) {
    if (Number.isFinite(t[key]) && t[key] < floor) {
      problems.push(`${key} must be at least twice uiMinLightEaseMs, which is ${floor}`);
    }
  }
  if (t.itemGentleMs < t.itemMs) problems.push('itemGentleMs must be at least itemMs');
  if (t.gapGentleMs < t.gapMs) problems.push('gapGentleMs must be at least gapMs');
  if (t.leadInGentleMs < t.leadInMs) problems.push('leadInGentleMs must be at least leadInMs');
  if (t.helpStepAfterMistakes <= t.offerHelpAfterMistakes) {
    problems.push('helpStepAfterMistakes must be greater than offerHelpAfterMistakes');
  }
  return problems;
}
