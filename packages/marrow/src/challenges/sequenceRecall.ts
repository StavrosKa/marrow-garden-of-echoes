// The recall round (level-2 design section 2.2, requirements 4 and 7). It is a pure reducer:
// stepRecall(state, input, dtMs) returns the next state and the events of that step. It reads no clock (dtMs is the
// session delta), no randomness (the sequence arrives ready), and no item content (an item is an opaque id). It does
// not call the help policy: the caller maps the events to help events.
//
// Time model. One step does these things, in order:
//   1. The clock advances by dtMs. A negative or non-finite dtMs counts as 0.
//   2. The schedule runs. After the lead-in the items are announced one by one, and when the last one has lasted its
//      time the player's turn opens ("yourTurn"). A large dtMs emits every crossed event, in order. Input is closed
//      until then.
//   3. The input is judged, only when input was already open at the start of the step, or when the input is a help
//      request. A step in which the turn opened ignores a selection or a replay request (the turn opens first).
//   4. A transition (a mistake, a replay, a help step, a completion) ends the step and drops its remaining time.
//
// The attempt. One attempt is a lead-in, a playback, and the player's turn. A wrong selection is a mistake: the
// attempt stops, the round plays again after the lead-in, and the player starts from the first item that help has not
// given. A replay does the same without a mistake. After helpAfter mistakes a help step runs: the sequence shortens
// once, when it can stay at minLength or more, and otherwise the next item is revealed ("given"). Items that help has
// given are entered at the start of every later attempt, so help always ends in a finished round.

import type { RecallWindows } from './recallTuning';

export type RecallPhase = 'starting' | 'leadIn' | 'playback' | 'yourTurn' | 'finished';

/** The round in progress. `given` and `entered` never exceed the length, and `given` never decreases. */
export interface RecallState {
  readonly windows: RecallWindows;
  /** The current sequence. It can be shortened once. Items are opaque ids. */
  readonly sequence: readonly string[];
  /** The length the round started with. */
  readonly fullLength: number;
  readonly phase: RecallPhase;
  /** Milliseconds since the lead-in of the current attempt began. */
  readonly elapsedMs: number;
  /** Items of the playback already announced. */
  readonly played: number;
  /** Correct entries of this attempt, including the items that help has given. */
  readonly entered: number;
  /** Leading items that help has provided. */
  readonly given: number;
  /** Mistakes on the current sequence since the last help step. */
  readonly mistakes: number;
  readonly shortened: boolean;
  /** Counts playbacks. The caller builds the activation id of a target from it. */
  readonly attempt: number;
  /** The retry after a mistake shows its hint. */
  readonly hint: boolean;
  /** "Continue with help" arrived while input was closed. It runs when the turn would open. */
  readonly pendingHelp: boolean;
  /** A help step was used in this round. */
  readonly byHelp: boolean;
}

export type RecallInput =
  | { readonly kind: 'selected'; readonly itemId: string }
  | { readonly kind: 'replayRequested' }
  | { readonly kind: 'helpRequested' };

export type RecallEvent =
  | { readonly kind: 'playbackStarted'; readonly attempt: number; readonly hint: boolean }
  | { readonly kind: 'itemPlayed'; readonly index: number; readonly itemId: string }
  | { readonly kind: 'yourTurn'; readonly attempt: number }
  | { readonly kind: 'entered'; readonly index: number; readonly itemId: string }
  | {
      readonly kind: 'mistake';
      readonly expected: string;
      readonly chosen: string;
      readonly count: number;
      readonly offerHelp: boolean;
    }
  | { readonly kind: 'helpStep'; readonly how: 'revealed' | 'shortened'; readonly given: number; readonly length: number }
  | { readonly kind: 'roundCompleted'; readonly byHelp: boolean };

/** A round ready to start. The first step starts the first playback. An empty sequence is finished at once. */
export function createRecall(windows: RecallWindows, sequence: readonly string[]): RecallState {
  return {
    windows,
    sequence: [...sequence],
    fullLength: sequence.length,
    phase: sequence.length > 0 ? 'starting' : 'finished',
    elapsedMs: 0,
    played: 0,
    entered: 0,
    given: 0,
    mistakes: 0,
    shortened: false,
    attempt: 0,
    hint: false,
    pendingHelp: false,
    byHelp: false,
  };
}

/** True while the player may select an item: the phase is the player's turn. */
export function isInputOpen(state: RecallState): boolean {
  return state.phase === 'yourTurn';
}

/** Starts a playback: the lead-in begins, the entries restart at the given items, and the attempt count rises. */
function restart(state: RecallState, hint: boolean, events: RecallEvent[]): RecallState {
  const attempt = state.attempt + 1;
  events.push({ kind: 'playbackStarted', attempt, hint });
  return {
    ...state,
    phase: 'leadIn',
    elapsedMs: 0,
    played: 0,
    entered: state.given,
    attempt,
    hint,
    pendingHelp: false,
  };
}

/** One help step: the sequence shortens once, otherwise the next item is revealed. The mistake count restarts. */
function helpStep(state: RecallState, events: RecallEvent[]): RecallState {
  const canShorten = !state.shortened && state.sequence.length - 1 >= state.windows.minLength;
  if (canShorten) {
    const sequence = state.sequence.slice(0, -1);
    const given = Math.min(state.given, sequence.length);
    events.push({ kind: 'helpStep', how: 'shortened', given, length: sequence.length });
    return { ...state, sequence, shortened: true, given, mistakes: 0, byHelp: true };
  }
  const given = Math.min(state.sequence.length, Math.max(state.given, state.entered) + 1);
  events.push({ kind: 'helpStep', how: 'revealed', given, length: state.sequence.length });
  return { ...state, given, mistakes: 0, byHelp: true };
}

/** The turn opens (or the round completes, or a waiting help request runs) once the playback has lasted its time. */
function openTurn(state: RecallState, events: RecallEvent[]): RecallState {
  if (state.pendingHelp) return restart(helpStep(state, events), false, events);
  if (state.entered >= state.sequence.length) {
    events.push({ kind: 'roundCompleted', byHelp: state.byHelp });
    return { ...state, phase: 'finished', elapsedMs: 0 };
  }
  events.push({ kind: 'yourTurn', attempt: state.attempt });
  return { ...state, phase: 'yourTurn' };
}

/** The schedule of the playback at the clock time of the step: the items announced so far, and the turn opening. */
function schedule(state: RecallState, events: RecallEvent[]): RecallState {
  const { itemMs, gapMs, leadInMs } = state.windows;
  const length = state.sequence.length;
  const stride = itemMs + gapMs;
  let next = state;
  while (next.played < length && next.elapsedMs >= leadInMs + next.played * stride) {
    const itemId = next.sequence[next.played] as string;
    events.push({ kind: 'itemPlayed', index: next.played, itemId });
    next = { ...next, played: next.played + 1, phase: 'playback' };
  }
  if (next.phase === 'leadIn' && next.elapsedMs >= leadInMs) next = { ...next, phase: 'playback' };
  const end = leadInMs + (length - 1) * stride + itemMs;
  if (next.played === length && next.elapsedMs >= end) return openTurn(next, events);
  return next;
}

/** The input of the player's turn (requirements 4.7, 4.8, 7.3, 7.5). */
function judge(state: RecallState, input: RecallInput, events: RecallEvent[]): RecallState {
  if (input.kind === 'replayRequested') return restart(state, false, events);
  if (input.kind === 'helpRequested') return restart(helpStep(state, events), false, events);
  const expected = state.sequence[state.entered];
  if (expected === undefined) return state;
  if (input.itemId === expected) {
    events.push({ kind: 'entered', index: state.entered, itemId: input.itemId });
    const entered = state.entered + 1;
    if (entered >= state.sequence.length) {
      events.push({ kind: 'roundCompleted', byHelp: state.byHelp });
      return { ...state, entered, phase: 'finished', elapsedMs: 0 };
    }
    return { ...state, entered };
  }
  const count = state.mistakes + 1;
  events.push({
    kind: 'mistake',
    expected,
    chosen: input.itemId,
    count,
    offerHelp: count >= state.windows.offerAfter,
  });
  const counted = { ...state, mistakes: count };
  return restart(count >= state.windows.helpAfter ? helpStep(counted, events) : counted, true, events);
}

/**
 * One step of the round (see the time model above). `dtMs` is the session delta since the previous step.
 * The state argument is not changed.
 */
export function stepRecall(
  state: RecallState,
  input: RecallInput | null,
  dtMs: number,
): { state: RecallState; events: readonly RecallEvent[] } {
  const events: RecallEvent[] = [];
  if (state.phase === 'finished') return { state, events };
  if (state.phase === 'starting') return { state: restart(state, false, events), events };
  const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  const wasOpen = state.phase === 'yourTurn';
  const clocked: RecallState = { ...state, elapsedMs: state.elapsedMs + dt };
  const scheduled = wasOpen ? clocked : schedule(clocked, events);
  // The step ends when the schedule made a transition: the turn opened, the round completed, or a help step restarted.
  const transitioned = events.some(
    (event) => event.kind === 'yourTurn' || event.kind === 'roundCompleted' || event.kind === 'playbackStarted',
  );
  if (transitioned && !(input?.kind === 'helpRequested' && scheduled.phase === 'yourTurn')) {
    return { state: scheduled, events };
  }
  if (input === null) return { state: scheduled, events };
  if (scheduled.phase === 'yourTurn') return { state: judge(scheduled, input, events), events };
  if (input.kind === 'helpRequested' && (scheduled.phase === 'leadIn' || scheduled.phase === 'playback')) {
    return { state: { ...scheduled, pendingHelp: true }, events };
  }
  return { state: scheduled, events };
}
