import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { recallWindowsFor, seedRng } from 'marrow/challenges';
import type { MotionLevel } from 'marrow/core';
import { loadWhisperHall } from './content';
import shipped from './content.json';
import { REPLAY_TARGET_ID, startHall, stepHall, type HallEvent, type HallInput, type HallState } from './rules';
import { HALL_TUNING } from './tuning';

// The properties of hall-level requirements 6.6, 7.6, 8.5 and 8.6. Each runs generated Echo challenges through stepHall and
// judges them from the states and the events, as the driver sees them. Problems are collected and checked once per run, as in
// attention.properties.test.ts. Timing values come from the tunings, never as literals.
const RUNS = 300;
const SHOWN = 5;
const content = loadWhisperHall(shipped);

const genMotion = fc.constantFrom<MotionLevel>('full', 'gentle', 'reduced');
const genSeed = fc.integer({ min: 0, max: 0xffffffff });

type Action = 'idle' | 'right' | 'wrong' | 'replay' | 'help';
interface Choice {
  readonly action: Action;
  readonly dtMs: number;
}
const genChoice: fc.Arbitrary<Choice> = fc.record({
  action: fc.constantFrom<Action>('idle', 'right', 'wrong', 'replay', 'help'),
  dtMs: fc.integer({ min: 0, max: 6000 }),
});
const genScript = fc.array(genChoice, { minLength: 1, maxLength: 400 });
const IDLE: Choice = { action: 'idle', dtMs: 0 };

function inputOf(state: HallState, action: Action): HallInput {
  const recall = state.recall;
  const expected = recall !== null && recall.phase === 'yourTurn' ? recall.sequence[recall.entered] : undefined;
  const wrong = state.items.find((item) => item !== expected) ?? 'none';
  switch (action) {
    case 'idle':
      return { selected: [] };
    case 'right':
      return { selected: [expected ?? 'none'] };
    case 'wrong':
      return { selected: [wrong] };
    case 'replay':
      return { selected: [REPLAY_TARGET_ID] };
    case 'help':
      return { selected: [], help: true };
  }
}

interface Outcome {
  readonly problems: string[];
  readonly done: boolean;
  readonly completions: number;
  readonly events: HallEvent[];
  readonly last: HallState;
}

/** Runs the challenge step by step and checks what every property shares: the candles and the warmth never fall. */
function play(
  motion: MotionLevel,
  seed: number,
  chooser: (state: HallState, step: number) => Choice,
  maxSteps: number,
): Outcome {
  let state = startHall(content, seedRng(seed), motion);
  const problems: string[] = [];
  const events: HallEvent[] = [];
  let completions = 0;
  for (let step = 0; step < maxSteps && !state.done; step++) {
    const choice = chooser(state, step);
    const before = state;
    const result = stepHall(state, inputOf(state, choice.action), choice.dtMs);
    state = result.state;
    events.push(...result.events);
    if (result.completed) completions += 1;
    if (state.litCandles < before.litCandles) problems.push(`step ${step}: litCandles fell from ${before.litCandles} to ${state.litCandles}`);
    if (state.warmth < before.warmth) problems.push(`step ${step}: warmth fell from ${before.warmth} to ${state.warmth}`);
    if (state.litCandles > state.totalCandles) problems.push(`step ${step}: litCandles ${state.litCandles} exceeds ${state.totalCandles}`);
    if (state.round < before.round) problems.push(`step ${step}: the round went back`);
  }
  return { problems, done: state.done, completions, events, last: state };
}

const FAST = (state: HallState): Choice =>
  state.recall !== null && state.recall.phase === 'yourTurn'
    ? { action: 'wrong', dtMs: 0 }
    : { action: 'idle', dtMs: 10_000 };

describe('Echo challenge properties (rules.properties.test.ts)', () => {
  it('8.5: the candles and the warmth never decrease, whatever the player does', () => {
    fc.assert(
      fc.property(genScript, genSeed, genMotion, (script, seed, motion) => {
        const out = play(motion, seed, (_s, step) => script[step] ?? IDLE, script.length);
        expect(out.problems.slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('8.1 6.6: at completion every candle is lit and the room is fully warm, and completion comes once', () => {
    fc.assert(
      fc.property(genScript, genSeed, genMotion, (script, seed, motion) => {
        const prefix = play(motion, seed, (_s, step) => script[step] ?? IDLE, script.length);
        const problems = [...prefix.problems];
        if (prefix.completions > 1) problems.push(`${prefix.completions} completions in the script`);
        // Then a compliant player finishes the round: only the right items and enough time.
        let state = prefix.last;
        let completions = prefix.completions;
        for (let i = 0; i < 400 && !state.done; i++) {
          const recall = state.recall;
          const expected = recall !== null && recall.phase === 'yourTurn' ? recall.sequence[recall.entered] : undefined;
          const result = stepHall(state, { selected: expected === undefined ? [] : [expected] }, 10_000);
          state = result.state;
          if (result.completed) completions += 1;
        }
        if (!state.done) problems.push('the challenge did not finish with a compliant player');
        if (state.litCandles !== state.totalCandles) problems.push(`${state.litCandles} of ${state.totalCandles} candles lit at the end`);
        if (state.warmth !== 1) problems.push(`warmth ${state.warmth} at the end`);
        if (completions !== 1) problems.push(`${completions} completions`);
        expect(problems.slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('8.6: a round that needed help lights exactly the candles of a round that did not', () => {
    fc.assert(
      fc.property(genSeed, genMotion, (seed, motion) => {
        const helped = play(motion, seed, FAST, 2000);
        const litOf = (events: HallEvent[]) => events.flatMap((e) => (e.kind === 'candlesLit' ? [[e.count, e.total]] : []));
        const problems = [...helped.problems];
        if (!helped.done) problems.push('the challenge did not finish');
        const expected = content.rounds.map((_, i) => [content.candles.perRound, content.candles.perRound * (i + 1)]);
        if (JSON.stringify(litOf(helped.events)) !== JSON.stringify(expected)) problems.push(`candles ${JSON.stringify(litOf(helped.events))}`);
        expect(problems.slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('7.6: with a wrong item in every turn, both rounds finish within the bound of the recall primitive', () => {
    fc.assert(
      fc.property(genSeed, genMotion, (seed, motion) => {
        const windows = recallWindowsFor(motion);
        const bound = content.rounds.reduce((sum, length) => sum + windows.helpAfter * (length + 1), 0);
        const out = play(motion, seed, FAST, 2000);
        const mistakes = out.events.filter((event) => event.kind === 'mistake').length;
        const problems = [...out.problems];
        if (!out.done) problems.push('the challenge did not finish');
        if (mistakes > bound) problems.push(`${mistakes} mistakes, above the bound of ${bound}`);
        if (out.completions !== 1) problems.push(`${out.completions} completions`);
        expect(problems.slice(0, SHOWN)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('6.6: only a step that starts in the celebration after the last round completes the stage', () => {
    fc.assert(
      fc.property(genScript, genSeed, genMotion, (script, seed, motion) => {
        let state = startHall(content, seedRng(seed), motion);
        const problems: string[] = [];
        script.forEach((choice, step) => {
          const before = state;
          const result = stepHall(state, inputOf(state, choice.action), choice.dtMs);
          state = result.state;
          if (result.completed) {
            const inCelebration = before.recall === null && before.celebrateLeftMs > 0;
            if (!inCelebration) problems.push(`step ${step}: completed outside the celebration`);
            if (before.round !== content.rounds.length - 1) problems.push(`step ${step}: completed in round ${before.round}`);
            if (choice.dtMs < before.celebrateLeftMs) problems.push(`step ${step}: completed before the celebration ended`);
          }
        });
        expect(problems.slice(0, SHOWN)).toEqual([]);
        expect(HALL_TUNING.celebrateMs).toBeGreaterThan(0);
      }),
      { numRuns: RUNS },
    );
  });
});
