import { describe, expect, it } from 'vitest';
import { TUNING } from '../core';
import { RECALL_TUNING, recallWindowsFor, validateRecallTuning, type RecallTuning } from './recallTuning';

/** The shipped values with some fields replaced. */
const withPatch = (patch: Partial<RecallTuning>): RecallTuning => ({ ...RECALL_TUNING, ...patch });
const EASE = TUNING.uiMinLightEaseMs;

describe('recall tuning (recallTuning.ts)', () => {
  it('tuning shipped valid', () => {
    expect(validateRecallTuning(RECALL_TUNING, EASE)).toEqual([]);
  });

  it('4.4 Reduced uses the Gentle values and Full uses the Full ones', () => {
    const full = recallWindowsFor('full');
    const gentle = recallWindowsFor('gentle');
    const reduced = recallWindowsFor('reduced');
    expect(full.itemMs).toBe(RECALL_TUNING.itemMs);
    expect(gentle.itemMs).toBe(RECALL_TUNING.itemGentleMs);
    expect(reduced).toEqual(gentle);
    expect(full.gapMs).toBe(RECALL_TUNING.gapMs);
    expect(gentle.leadInMs).toBe(RECALL_TUNING.leadInGentleMs);
    expect(full.offerAfter).toBe(RECALL_TUNING.offerHelpAfterMistakes);
    expect(full.helpAfter).toBe(RECALL_TUNING.helpStepAfterMistakes);
    expect(full.minLength).toBe(RECALL_TUNING.minLength);
  });

  it('rejects an item shorter than twice the light ease', () => {
    const problems = validateRecallTuning(withPatch({ itemMs: EASE + EASE - 1 }), EASE);
    expect(problems.join('\n')).toContain('itemMs must be at least twice uiMinLightEaseMs');
  });

  it('rejects a Gentle item shorter than twice the light ease', () => {
    const problems = validateRecallTuning(withPatch({ itemMs: EASE + EASE, itemGentleMs: EASE }), EASE);
    expect(problems.join('\n')).toContain('itemGentleMs must be at least twice uiMinLightEaseMs');
  });

  it('rejects a negative gap', () => {
    const problems = validateRecallTuning(withPatch({ gapMs: -1 }), EASE);
    expect(problems.join('\n')).toContain('gapMs must be a finite number of milliseconds, not negative');
  });

  it('rejects a Gentle value below its Full value', () => {
    const problems = validateRecallTuning(
      withPatch({ itemGentleMs: RECALL_TUNING.itemMs - 1, gapGentleMs: RECALL_TUNING.gapMs - 1, leadInGentleMs: RECALL_TUNING.leadInMs - 1 }),
      EASE,
    );
    const text = problems.join('\n');
    expect(text).toContain('itemGentleMs must be at least itemMs');
    expect(text).toContain('gapGentleMs must be at least gapMs');
    expect(text).toContain('leadInGentleMs must be at least leadInMs');
  });

  it('rejects a help step that does not come after the offer', () => {
    const problems = validateRecallTuning(withPatch({ helpStepAfterMistakes: RECALL_TUNING.offerHelpAfterMistakes }), EASE);
    expect(problems.join('\n')).toContain('helpStepAfterMistakes must be greater than offerHelpAfterMistakes');
  });

  it('rejects a minimum length below 1', () => {
    const problems = validateRecallTuning(withPatch({ minLength: 0 }), EASE);
    expect(problems.join('\n')).toContain('minLength must be a whole number of at least 1');
  });

  it('rejects a value that is not finite', () => {
    const problems = validateRecallTuning(withPatch({ leadInMs: Number.NaN }), EASE);
    expect(problems.join('\n')).toContain('leadInMs must be a positive, finite number of milliseconds');
  });
});
