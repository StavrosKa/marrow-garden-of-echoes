import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { MotionLevel } from '../core';
import { recallWindowsFor, type RecallWindows } from './recallTuning';
import { createRecall, stepRecall, type RecallEvent, type RecallInput, type RecallState } from './sequenceRecall';

// The properties of level-2 requirements 4.5, 4.6, 7.6 and 7.7. Each runs generated rounds through stepRecall and
// judges them from the events and the states, as the caller sees them. Problems are collected and checked once per run,
// because an expect call for every step is too slow (as in attention.properties.test.ts). Timing values come from the
// recall tuning, never as literals.
const RUNS = 300;
/** How many problems of a failing run are shown. */
const SHOWN = 5;

const genMotion = fc.constantFrom<MotionLevel>('full', 'gentle', 'reduced');
/** A sequence of two or three distinct items, as in rounds 1 and 2. */
const genSequence = fc.constantFrom(2, 3).map((length) => Array.from({ length }, (_, i) => `i${i}`));

type Action = 'idle' | 'right' | 'wrong' | 'replay' | 'help';
interface Choice {
  readonly action: Action;
  readonly dtMs: number;
}
const genChoice: fc.Arbitrary<Choice> = fc.record({
  action: fc.constantFrom<Action>('idle', 'right', 'wrong', 'replay', 'help'),
  dtMs: fc.integer({ min: 0, max: 5000 }),
});
const genScript = fc.array(genChoice, { minLength: 1, maxLength: 300 });
const IDLE: Choice = { action: 'idle', dtMs: 0 };

/** The input of an action for the state the step will see. A selection names the expected item or another one. */
function inputFor(state: RecallState, action: Action): RecallInput | null {
  const expected = state.sequence[state.entered] ?? 'none';
  switch (action) {
    case 'idle':
      return null;
    case 'right':
      return { kind: 'selected', itemId: expected };
    case 'wrong':
      return { kind: 'selected', itemId: `${expected}-other` };
    case 'replay':
      return { kind: 'replayRequested' };
    case 'help':
      return { kind: 'helpRequested' };
  }
}

interface Outcome {
  readonly problems: string[];
  readonly finished: boolean;
  readonly mistakes: number;
  readonly events: readonly RecallEvent[];
  readonly last: RecallState;
}

/** Runs one round, step by step, and checks the invariants that every property shares. */
function play(
  windows: RecallWindows,
  sequence: readonly string[],
  chooser: (state: RecallState, step: number) => Choice,
  maxSteps: number,
): Outcome {
  let state = createRecall(windows, sequence);
  const problems: string[] = [];
  const all: RecallEvent[] = [];
  let mistakes = 0;
  const opened = new Set<number>();
  for (let step = 0; step < maxSteps && state.phase !== 'finished'; step++) {
    const choice = chooser(state, step);
    const before = state;
    const input = inputFor(state, choice.action);
    const result = stepRecall(state, input, choice.dtMs);
    const after = result.state;
    for (const event of result.events) {
      all.push(event);
      if (event.kind === 'yourTurn') opened.add(event.attempt);
      if (event.kind === 'mistake') mistakes++;
    }
    const judged = result.events.filter((event) => event.kind === 'entered' || event.kind === 'mistake');
    // 4.5: no selection is accepted unless input was open at the start of the step.
    if (input?.kind === 'selected' && before.phase !== 'yourTurn' && judged.length > 0) {
      problems.push(`step ${step}: a selection was accepted in phase ${before.phase}`);
    }
    // 4.6: the turn of an attempt opened before any entry or mistake of that attempt.
    if (judged.length > 0 && !opened.has(before.attempt)) {
      problems.push(`step ${step}: an entry of attempt ${before.attempt} came before its yourTurn`);
    }
    // 7.7: a replay never adds a mistake.
    if (input?.kind === 'replayRequested' && before.phase === 'yourTurn') {
      if (after.mistakes !== before.mistakes || result.events.some((event) => event.kind === 'mistake')) {
        problems.push(`step ${step}: a replay changed the mistakes`);
      }
    }
    // The shared bounds: the counts stay inside the sequence, and given only falls when the sequence is shortened.
    if (after.given > after.sequence.length || after.entered > after.sequence.length) {
      problems.push(`step ${step}: given ${after.given} or entered ${after.entered} exceeds length ${after.sequence.length}`);
    }
    if (after.given < before.given && !result.events.some((event) => event.kind === 'helpStep' && event.how === 'shortened')) {
      problems.push(`step ${step}: given fell from ${before.given} to ${after.given} without a shortening`);
    }
    if (after.entered < after.given) problems.push(`step ${step}: entered ${after.entered} is below given ${after.given}`);
    state = after;
  }
  return { problems, finished: state.phase === 'finished', mistakes, events: all, last: state };
}

/** The adversarial driver: a wrong item in every turn, and enough time to reach the next turn otherwise. */
const ADVERSARIAL = (state: RecallState): Choice => ({
  action: state.phase === 'yourTurn' ? 'wrong' : 'idle',
  dtMs: 100_000,
});

describe('recall round properties (sequenceRecall.properties.test.ts)', () => {
  it('input is closed during the playback', () => {
    fc.assert(
      fc.property(genScript, genSequence, genMotion, (script, sequence, motion) => {
        const out = play(recallWindowsFor(motion), sequence, (_s, step) => script[step] ?? IDLE, script.length);
        expect(out.problems.filter((p) => p.includes('was accepted')).slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('yourTurn comes before the first accepted selection of an attempt', () => {
    fc.assert(
      fc.property(genScript, genSequence, genMotion, (script, sequence, motion) => {
        const out = play(recallWindowsFor(motion), sequence, (_s, step) => script[step] ?? IDLE, script.length);
        expect(out.problems.filter((p) => p.includes('before its yourTurn')).slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('a replay never changes the mistake count', () => {
    fc.assert(
      fc.property(genScript, genSequence, genMotion, (script, sequence, motion) => {
        const out = play(recallWindowsFor(motion), sequence, (_s, step) => script[step] ?? IDLE, script.length);
        expect(out.problems.filter((p) => p.includes('replay')).slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('given and entered stay inside the sequence, and given only falls by a shortening', () => {
    fc.assert(
      fc.property(genScript, genSequence, genMotion, (script, sequence, motion) => {
        const out = play(recallWindowsFor(motion), sequence, (_s, step) => script[step] ?? IDLE, script.length);
        const shared = out.problems.filter((p) => p.includes('exceeds') || p.includes('given fell') || p.includes('below given'));
        expect(shared.slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('with a wrong item in every turn, every round completes within helpAfter * (L + 1) mistakes', () => {
    fc.assert(
      fc.property(genSequence, genMotion, (sequence, motion) => {
        const windows = recallWindowsFor(motion);
        const bound = windows.helpAfter * (sequence.length + 1);
        const out = play(windows, sequence, ADVERSARIAL, 1000);
        const problems = [...out.problems];
        if (!out.finished) problems.push('the round did not finish');
        if (out.mistakes > bound) problems.push(`${out.mistakes} mistakes, above the bound of ${bound}`);
        const completed = out.events.filter((event) => event.kind === 'roundCompleted');
        if (completed.length !== 1) problems.push(`${completed.length} roundCompleted events`);
        expect(problems.slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('any script ends in a finished round once the right items are entered, whatever came before', () => {
    fc.assert(
      fc.property(genScript, genSequence, genMotion, (script, sequence, motion) => {
        const windows = recallWindowsFor(motion);
        const run = (): Outcome =>
          play(windows, sequence, (state, step) => script[step] ?? (state.phase === 'yourTurn' ? { action: 'right', dtMs: 0 } : { action: 'idle', dtMs: 100_000 }), script.length + 100);
        const first = run();
        expect(first.finished).toBe(true);
        // The round is a function of its inputs: the same script gives the same events (the state is a plain value).
        expect(run().events).toEqual(first.events);
      }),
      { numRuns: RUNS },
    );
  });
});
