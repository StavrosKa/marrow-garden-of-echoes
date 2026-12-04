// The rules of Whisper Hall (hall-level design 2.5; requirements 1.5, 6.1 to 6.6, 7.1, 8.1 to 8.6). The door target opens the door
// and nothing else does. The Echo challenge runs two rounds of the recall primitive, lights the candles and warms the room,
// and completes once. Times come from the recall windows and HALL_TUNING, never as literals.
import { describe, expect, it } from 'vitest';
import { recallWindowsFor, seedRng } from 'marrow/challenges';
import { loadWhisperHall } from './content';
import shipped from './content.json';
import {
  ARCH_TARGET_ID,
  createDoor,
  DOOR_TARGET_ID,
  hallCueOf,
  REPLAY_TARGET_ID,
  startHall,
  stepDoor,
  stepHall,
  type HallEvent,
  type HallInput,
  type HallState,
} from './rules';
import { HALL_TUNING } from './tuning';

const content = loadWhisperHall(shipped);
const WINDOWS = recallWindowsFor('full');
/** A step long enough to play any sequence through, and to end a celebration. */
const BIG_STEP = HALL_TUNING.celebrateMs + WINDOWS.leadInMs + 4 * (WINDOWS.itemMs + WINDOWS.gapMs);

const expectedOf = (state: HallState): string | undefined =>
  state.recall !== null && state.recall.phase === 'yourTurn' ? state.recall.sequence[state.recall.entered] : undefined;

/** Runs the hall with a chooser for the input of each step until it completes, and returns every event. */
function run(
  chooser: (state: HallState) => HallInput,
  seed = 42,
  maxSteps = 5000,
): { state: HallState; events: HallEvent[]; completions: number; steps: number } {
  let state = startHall(content, seedRng(seed), 'full');
  const events: HallEvent[] = [];
  let completions = 0;
  let steps = 0;
  while (steps < maxSteps && !state.done) {
    const result = stepHall(state, chooser(state), BIG_STEP);
    state = result.state;
    events.push(...result.events);
    if (result.completed) completions += 1;
    steps += 1;
  }
  return { state, events, completions, steps };
}

const perfect = (state: HallState): HallInput => {
  const expected = expectedOf(state);
  return { selected: expected === undefined ? [] : [expected] };
};

describe('the door target (rules.ts; hall-level requirement 1.5)', () => {
  it('the arch comes first: the handle does nothing until the arch is selected, and then the handle opens the door, once', () => {
    const arch = createDoor();
    expect(arch.targetId).toBe(ARCH_TARGET_ID);
    expect(stepDoor(arch, [DOOR_TARGET_ID])).toEqual({ state: arch, opened: false, archDone: false });
    const afterArch = stepDoor(arch, [ARCH_TARGET_ID]);
    expect(afterArch.archDone).toBe(true);
    expect(afterArch.opened).toBe(false);
    expect(afterArch.state).toEqual({ phase: 'door', targetId: DOOR_TARGET_ID, done: false });
    const state = afterArch.state;
    expect(stepDoor(state, [ARCH_TARGET_ID]).archDone).toBe(false);
    const result = stepDoor(state, [DOOR_TARGET_ID]);
    expect(result.opened).toBe(true);
    expect(result.state.done).toBe(true);
    expect(stepDoor(result.state, [DOOR_TARGET_ID]).opened).toBe(false);
  });

  it('selecting nothing, or another target, does not open the door and changes nothing', () => {
    const state = createDoor();
    expect(stepDoor(state, []).opened).toBe(false);
    expect(stepDoor(state, ['some-other-target', REPLAY_TARGET_ID]).opened).toBe(false);
    expect(stepDoor(state, []).state).toEqual(state);
  });
});

describe('the cue of the playback (rules.ts; hall-level requirement 9.4)', () => {
  it('9.4: the item announced last is the cue for one item, and there is no cue in the lead-in, in a gap or in the turn', () => {
    let state = startHall(content, seedRng(42), 'full');
    state = stepHall(state, { selected: [] }, 0).state;
    expect(hallCueOf(state)).toBeNull();
    const sequence = state.recall?.sequence ?? [];
    state = stepHall(state, { selected: [] }, WINDOWS.leadInMs - 1).state;
    expect(hallCueOf(state)).toBeNull();
    state = stepHall(state, { selected: [] }, 1).state;
    expect(hallCueOf(state)).toBe(sequence[0]);
    state = stepHall(state, { selected: [] }, WINDOWS.itemMs - 1).state;
    expect(hallCueOf(state)).toBe(sequence[0]);
    state = stepHall(state, { selected: [] }, 1).state;
    expect(hallCueOf(state)).toBeNull();
    state = stepHall(state, { selected: [] }, WINDOWS.gapMs).state;
    expect(hallCueOf(state)).toBe(sequence[1]);
    state = stepHall(state, { selected: [] }, WINDOWS.itemMs).state;
    expect(state.recall?.phase).toBe('yourTurn');
    expect(hallCueOf(state)).toBeNull();
  });
});

describe('the Echo challenge (rules.ts; hall-level requirements 6, 8)', () => {
  it('6.1 6.2: round 1 has two items and round 2 three, each sequence without repeats, from the echo objects', () => {
    const { events } = run(perfect);
    const sequences = events.flatMap((event) => (event.kind === 'roundStarted' ? [event.sequence] : []));
    // The first round is drawn at start; the second one is announced when it starts.
    expect(sequences).toHaveLength(1);
    const second = sequences[0] ?? [];
    expect(second).toHaveLength(content.rounds[1] ?? 0);
    expect(new Set(second).size).toBe(second.length);
    const first = startHall(content, seedRng(42), 'full').recall?.sequence ?? [];
    expect(first).toHaveLength(content.rounds[0] ?? 0);
    expect(new Set(first).size).toBe(first.length);
    for (const item of [...first, ...second]) expect(content.echoes.objects.map((object) => object.stem)).toContain(item);
  });

  it('6.6: a perfect player completes the stage once, after both rounds', () => {
    const { state, completions, events } = run(perfect);
    expect(completions).toBe(1);
    expect(state.done).toBe(true);
    expect(events.filter((event) => event.kind === 'roundCompleted')).toHaveLength(2);
    // After completion the stage returns no events and completes no more.
    expect(stepHall(state, perfect(state), BIG_STEP)).toEqual({ state, events: [], completed: false });
  });

  it('8.1 8.2: each round lights three candles and warms the room by one step, and nothing is lit twice', () => {
    const { events } = run(perfect);
    const lit = events.flatMap((event) => (event.kind === 'candlesLit' ? [event] : []));
    expect(lit.map((event) => [event.count, event.total])).toEqual([
      [content.candles.perRound, content.candles.perRound],
      [content.candles.perRound, content.candles.slots.length],
    ]);
    const warmth = events.flatMap((event) => (event.kind === 'roomWarmed' ? [event.warmth] : []));
    expect(warmth).toEqual([1 / content.rounds.length, 1]);
  });

  it('6.5: round 1 completing does not complete the stage, and the next round starts after the celebration', () => {
    let state = startHall(content, seedRng(42), 'full');
    let completed = false;
    let sawSecondRound = false;
    for (let i = 0; i < 5000 && !sawSecondRound && !completed; i++) {
      const result = stepHall(state, perfect(state), BIG_STEP);
      state = result.state;
      completed = result.completed;
      sawSecondRound = result.events.some((event) => event.kind === 'roundStarted');
    }
    expect(completed).toBe(false);
    expect(sawSecondRound).toBe(true);
    expect(state.round).toBe(1);
    expect(state.litCandles).toBe(content.candles.perRound);
  });

  it('6.5: during the celebration the recall is null, and it counts down on dtMs', () => {
    let state = startHall(content, seedRng(42), 'full');
    for (let i = 0; i < 5000 && state.recall !== null; i++) state = stepHall(state, perfect(state), WINDOWS.itemMs).state;
    expect(state.recall).toBeNull();
    expect(state.celebrateLeftMs).toBe(HALL_TUNING.celebrateMs);
    const some = stepHall(state, { selected: [] }, HALL_TUNING.celebrateMs / 2);
    expect(some.state.celebrateLeftMs).toBe(HALL_TUNING.celebrateMs / 2);
    expect(some.completed).toBe(false);
    const none = stepHall(state, { selected: [] }, Number.NaN);
    expect(none.state.celebrateLeftMs).toBe(HALL_TUNING.celebrateMs);
  });

  it('7.1 8.5: a wrong item replays with its hint, and no candle is lit and no warmth is added by it', () => {
    let state = startHall(content, seedRng(42), 'full');
    state = stepHall(state, { selected: [] }, 0).state;
    state = stepHall(state, { selected: [] }, BIG_STEP).state;
    expect(state.recall?.phase).toBe('yourTurn');
    const wrong = state.items.find((item) => item !== expectedOf(state)) ?? '';
    const result = stepHall(state, { selected: [wrong] }, 0);
    expect(result.events.map((event) => event.kind)).toEqual(['mistake', 'playbackStarted']);
    expect(result.state.litCandles).toBe(0);
    expect(result.state.warmth).toBe(0);
  });

  it('4.7 7.7: the replay target restarts the playback without a mistake', () => {
    let state = startHall(content, seedRng(42), 'full');
    state = stepHall(state, { selected: [] }, 0).state;
    state = stepHall(state, { selected: [] }, BIG_STEP).state;
    const result = stepHall(state, { selected: [REPLAY_TARGET_ID] }, 0);
    expect(result.events.map((event) => event.kind)).toEqual(['playbackStarted']);
    expect(result.state.recall?.mistakes).toBe(0);
    expect(result.state.recall?.hint).toBe(false);
  });

  it('7.5: "continue with help" runs a help step in the turn', () => {
    let state = startHall(content, seedRng(42), 'full');
    state = stepHall(state, { selected: [] }, 0).state;
    state = stepHall(state, { selected: [] }, BIG_STEP).state;
    const result = stepHall(state, { selected: [], help: true }, 0);
    expect(result.events.map((event) => event.kind)).toEqual(['helpStep', 'playbackStarted']);
  });

  it('8.6: a round completed with help lights the same candles as one completed without', () => {
    const wrongAlways = (state: HallState): HallInput => {
      const recall = state.recall;
      if (recall === null || recall.phase !== 'yourTurn') return { selected: [] };
      return { selected: [state.items.find((item) => item !== expectedOf(state)) ?? ''] };
    };
    const helped = run(wrongAlways);
    const clean = run(perfect);
    const litOf = (events: HallEvent[]) => events.flatMap((event) => (event.kind === 'candlesLit' ? [[event.count, event.total]] : []));
    expect(litOf(helped.events)).toEqual(litOf(clean.events));
    expect(helped.state.done).toBe(true);
    expect(helped.completions).toBe(1);
    const completedByHelp = helped.events.flatMap((event) => (event.kind === 'roundCompleted' ? [event.byHelp] : []));
    expect(completedByHelp).toEqual([true, true]);
  });

  it('6.2: the sequences depend on the seed and are the same for the same seed', () => {
    const first = (seed: number) => startHall(content, seedRng(seed), 'full').recall?.sequence.join(',') ?? '';
    expect(first(42)).toBe(first(42));
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) seen.add(first(seed));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('6.1: Gentle and Reduced motion use the Gentle windows for the same rounds', () => {
    const full = startHall(content, seedRng(42), 'full');
    const gentle = startHall(content, seedRng(42), 'gentle');
    const reduced = startHall(content, seedRng(42), 'reduced');
    expect(gentle.recall?.windows).toEqual(recallWindowsFor('gentle'));
    expect(reduced.recall?.windows).toEqual(gentle.recall?.windows);
    expect(full.recall?.windows).toEqual(recallWindowsFor('full'));
    expect(gentle.recall?.sequence).toEqual(full.recall?.sequence);
  });
});
