import { describe, expect, it } from 'vitest';
import { recallWindowsFor } from './recallTuning';
import {
  createRecall,
  isInputOpen,
  stepRecall,
  type RecallEvent,
  type RecallInput,
  type RecallState,
} from './sequenceRecall';

// The examples of level-2 requirements 4 and 7. Times come from the recall windows, never as literals.
const W = recallWindowsFor('full');
const STRIDE = W.itemMs + W.gapMs;
/** The time from the start of an attempt to the opening of the turn, for a sequence of `length` items. */
const openAfter = (length: number): number => W.leadInMs + (length - 1) * STRIDE + W.itemMs;

const select = (itemId: string): RecallInput => ({ kind: 'selected', itemId });
const kinds = (events: readonly RecallEvent[]): string[] => events.map((event) => event.kind);

/** A round that has taken its first step: the first playback has started. */
function started(sequence: readonly string[]): RecallState {
  return stepRecall(createRecall(W, sequence), null, 0).state;
}

/** A round whose first turn is open. */
function open(sequence: readonly string[]): RecallState {
  const result = stepRecall(started(sequence), null, openAfter(sequence.length));
  return result.state;
}

/** The turn of the attempt that follows a restart: runs the playback through. */
function reopen(state: RecallState): RecallState {
  return stepRecall(state, null, openAfter(state.sequence.length)).state;
}

describe('the recall round (sequenceRecall.ts)', () => {
  it('4.3 the first step starts the first playback, without a hint', () => {
    const result = stepRecall(createRecall(W, ['a', 'b']), null, 0);
    expect(result.events).toEqual([{ kind: 'playbackStarted', attempt: 1, hint: false }]);
    expect(result.state.phase).toBe('leadIn');
    expect(isInputOpen(result.state)).toBe(false);
  });

  it('4.4 a large dtMs emits every crossed event in order, ending with yourTurn', () => {
    const result = stepRecall(started(['a', 'b']), null, openAfter(2));
    expect(result.events).toEqual([
      { kind: 'itemPlayed', index: 0, itemId: 'a' },
      { kind: 'itemPlayed', index: 1, itemId: 'b' },
      { kind: 'yourTurn', attempt: 1 },
    ]);
    expect(isInputOpen(result.state)).toBe(true);
  });

  it('4.4 an item is announced at its time and not before', () => {
    const before = stepRecall(started(['a', 'b']), null, W.leadInMs - 1);
    expect(before.events).toEqual([]);
    expect(before.state.phase).toBe('leadIn');
    const first = stepRecall(before.state, null, 1);
    expect(kinds(first.events)).toEqual(['itemPlayed']);
    expect(first.state.phase).toBe('playback');
    const second = stepRecall(first.state, null, STRIDE - 1);
    expect(second.events).toEqual([]);
    const third = stepRecall(second.state, null, 1);
    expect(third.events).toEqual([{ kind: 'itemPlayed', index: 1, itemId: 'b' }]);
  });

  it('4.5 a selection during the playback changes nothing', () => {
    const playing = stepRecall(started(['a', 'b']), null, W.leadInMs).state;
    const result = stepRecall(playing, select('a'), 1);
    expect(kinds(result.events)).not.toContain('entered');
    expect(kinds(result.events)).not.toContain('mistake');
    expect(result.state.entered).toBe(0);
    expect(result.state.mistakes).toBe(0);
  });

  it('4.6 a selection in the step that opens the turn is ignored, and the next one counts', () => {
    const playing = started(['a', 'b']);
    const opening = stepRecall(playing, select('a'), openAfter(2));
    expect(kinds(opening.events)).toEqual(['itemPlayed', 'itemPlayed', 'yourTurn']);
    expect(opening.state.entered).toBe(0);
    const next = stepRecall(opening.state, select('a'), 0);
    expect(next.events).toEqual([{ kind: 'entered', index: 0, itemId: 'a' }]);
  });

  it('4.10 the right items complete the round, not by help', () => {
    let state = open(['a', 'b']);
    state = stepRecall(state, select('a'), 0).state;
    const last = stepRecall(state, select('b'), 0);
    expect(last.events).toEqual([
      { kind: 'entered', index: 1, itemId: 'b' },
      { kind: 'roundCompleted', byHelp: false },
    ]);
    expect(last.state.phase).toBe('finished');
  });

  it('4.8 a wrong item is a mistake: the attempt stops, the playback starts again with its hint', () => {
    const state = open(['a', 'b']);
    const result = stepRecall(state, select('c'), 0);
    expect(result.events).toEqual([
      { kind: 'mistake', expected: 'a', chosen: 'c', count: 1, offerHelp: false },
      { kind: 'playbackStarted', attempt: 2, hint: true },
    ]);
    expect(result.state.phase).toBe('leadIn');
    expect(result.state.entered).toBe(0);
    expect(result.state.hint).toBe(true);
  });

  it('4.8 a mistake after one correct entry discards the entries of that attempt', () => {
    let state = open(['a', 'b']);
    state = stepRecall(state, select('a'), 0).state;
    const result = stepRecall(state, select('c'), 0);
    expect(result.events[0]).toEqual({ kind: 'mistake', expected: 'b', chosen: 'c', count: 1, offerHelp: false });
    expect(result.state.entered).toBe(0);
  });

  it('4.7 a replay restarts the playback, adds no mistake and has no hint', () => {
    let state = open(['a', 'b']);
    state = stepRecall(state, select('a'), 0).state;
    const result = stepRecall(state, { kind: 'replayRequested' }, 0);
    expect(result.events).toEqual([{ kind: 'playbackStarted', attempt: 2, hint: false }]);
    expect(result.state.mistakes).toBe(0);
    expect(result.state.entered).toBe(0);
    expect(result.state.hint).toBe(false);
  });

  it('7.2 the second mistake offers help, the first does not', () => {
    let state = open(['a', 'b']);
    const first = stepRecall(state, select('c'), 0);
    state = reopen(first.state);
    const second = stepRecall(state, select('c'), 0);
    const flags = (events: readonly RecallEvent[]) => events.flatMap((event) => (event.kind === 'mistake' ? [event.offerHelp] : []));
    expect(flags(first.events)).toEqual([false]);
    expect(flags(second.events)).toEqual([true]);
  });

  /** Makes `count` mistakes in a row and returns the events of the last step and the state after it. */
  function mistakes(start: RecallState, count: number): { state: RecallState; events: readonly RecallEvent[] } {
    let state = start;
    let events: readonly RecallEvent[] = [];
    for (let i = 0; i < count; i++) {
      const turn = isInputOpen(state) ? state : reopen(state);
      const result = stepRecall(turn, select('wrong'), 0);
      state = result.state;
      events = result.events;
    }
    return { state, events };
  }

  it('7.3 round 1: the third mistake reveals the next item, and the revealed item is entered at the retry', () => {
    const third = mistakes(open(['a', 'b']), W.helpAfter);
    expect(third.events.map((event) => event.kind)).toEqual(['mistake', 'helpStep', 'playbackStarted']);
    expect(third.events[1]).toEqual({ kind: 'helpStep', how: 'revealed', given: 1, length: 2 });
    expect(third.state.mistakes).toBe(0);
    const retry = reopen(third.state);
    expect(retry.entered).toBe(1);
    const done = stepRecall(retry, select('b'), 0);
    expect(done.events).toEqual([
      { kind: 'entered', index: 1, itemId: 'b' },
      { kind: 'roundCompleted', byHelp: true },
    ]);
  });

  it('7.3 round 2: the first help step shortens the sequence by one, and the next reveals', () => {
    const first = mistakes(open(['a', 'b', 'c']), W.helpAfter);
    expect(first.events[1]).toEqual({ kind: 'helpStep', how: 'shortened', given: 0, length: 2 });
    expect(first.state.sequence).toEqual(['a', 'b']);
    const second = mistakes(reopen(first.state), W.helpAfter);
    expect(second.events[1]).toEqual({ kind: 'helpStep', how: 'revealed', given: 1, length: 2 });
    expect(second.state.sequence).toEqual(['a', 'b']);
  });

  it('7.3 a help step that gives every item completes the round after its playback', () => {
    let state = mistakes(open(['a', 'b']), W.helpAfter).state;
    state = mistakes(reopen(state), W.helpAfter).state;
    expect(state.given).toBe(2);
    const done = stepRecall(state, null, openAfter(2));
    expect(done.events[done.events.length - 1]).toEqual({ kind: 'roundCompleted', byHelp: true });
    expect(done.state.phase).toBe('finished');
  });

  it('7.5 "continue with help" in the turn runs a help step and replays', () => {
    const result = stepRecall(open(['a', 'b']), { kind: 'helpRequested' }, 0);
    expect(kinds(result.events)).toEqual(['helpStep', 'playbackStarted']);
    expect(result.state.given).toBe(1);
    expect(result.state.mistakes).toBe(0);
  });

  it('7.5 "continue with help" during the playback waits and runs when the turn would open', () => {
    const playing = stepRecall(started(['a', 'b']), null, W.leadInMs).state;
    const asked = stepRecall(playing, { kind: 'helpRequested' }, 0);
    expect(asked.events).toEqual([]);
    expect(asked.state.pendingHelp).toBe(true);
    const opening = stepRecall(asked.state, null, openAfter(2));
    // The first item was announced when the lead-in ended, so only the second one is left to announce.
    expect(kinds(opening.events)).toEqual(['itemPlayed', 'helpStep', 'playbackStarted']);
    expect(opening.events).not.toContainEqual({ kind: 'yourTurn', attempt: 1 });
    expect(opening.state.pendingHelp).toBe(false);
  });

  it('7.5 "continue with help" in the step that opens the turn is not lost', () => {
    const opening = stepRecall(started(['a', 'b']), { kind: 'helpRequested' }, openAfter(2));
    expect(kinds(opening.events)).toEqual(['itemPlayed', 'itemPlayed', 'yourTurn', 'helpStep', 'playbackStarted']);
  });

  it('4.12 a negative, zero or non-finite dtMs adds no time', () => {
    for (const dt of [-5, 0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = stepRecall(started(['a', 'b']), null, dt);
      expect(result.state.elapsedMs).toBe(0);
      expect(result.events).toEqual([]);
    }
  });

  it('4.2 an empty sequence is finished at once and never emits an event', () => {
    const state = createRecall(W, []);
    expect(state.phase).toBe('finished');
    expect(stepRecall(state, null, openAfter(1))).toEqual({ state, events: [] });
  });

  it('4.3 a finished round ignores every input', () => {
    let state = open(['a']);
    state = stepRecall(state, select('a'), 0).state;
    expect(state.phase).toBe('finished');
    expect(stepRecall(state, select('a'), 0).events).toEqual([]);
    expect(stepRecall(state, { kind: 'helpRequested' }, 0).events).toEqual([]);
  });

  it('4.3 the state argument is not changed', () => {
    const state = open(['a', 'b']);
    const copy = structuredClone(state);
    stepRecall(state, select('c'), 0);
    expect(state).toEqual(copy);
  });
});
