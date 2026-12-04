// The rules of Whisper Hall (hall-level design 2.5; requirements 1, 4 to 8). Two pure parts. The door target: one target,
// and selecting it opens the door. The Echo challenge: two rounds of the recall primitive over the three echo objects,
// with the candles and the warmth of the room that only rise. Nothing here reads a clock (time arrives as dtMs), the
// help levels, the placement or any text: each line is a copy key that the driver looks up.
import {
  createRecall,
  recallWindowsFor,
  shuffle,
  stepRecall,
  type RecallEvent,
  type RecallInput,
  type RecallState,
  type Rng,
} from 'marrow/challenges';
import type { MotionLevel } from 'marrow/core';
import type { HallCopy, WhisperHallContent } from './content';
import { HALL_TUNING } from './tuning';

/** The id of the door target (Req 1.1). */
export const DOOR_TARGET_ID = 'hall-door';
/** The id of the replay target (Req 5.1, 5.6). */
export const REPLAY_TARGET_ID = 'hall-replay';

/** The id of the stone-arch target, the first step in front of the hall (owner, 2026-12-04). */
export const ARCH_TARGET_ID = 'hall-arch';

/** In front of the hall: first the arch, then the door handle (owner, 2026-12-04). */
export interface DoorState {
  readonly phase: 'arch' | 'door';
  readonly targetId: typeof ARCH_TARGET_ID | typeof DOOR_TARGET_ID;
  readonly done: boolean;
}

/** The arch target, not yet selected. */
export function createDoor(): DoorState {
  return { phase: 'arch', targetId: ARCH_TARGET_ID, done: false };
}

/**
 * Selecting the arch brings the door (`archDone`); selecting the handle then opens the door, once. Any other selection, and a
 * later one, changes nothing (Req 1.5).
 */
export function stepDoor(state: DoorState, selectedTargetIds: readonly string[]): { state: DoorState; opened: boolean; archDone: boolean } {
  if (state.done || !selectedTargetIds.includes(state.targetId)) return { state, opened: false, archDone: false };
  if (state.phase === 'arch') return { state: { phase: 'door', targetId: DOOR_TARGET_ID, done: false }, opened: false, archDone: true };
  return { state: { ...state, done: true }, opened: true, archDone: false };
}

export type HallEvent =
  | RecallEvent
  | { readonly kind: 'roundStarted'; readonly round: number; readonly sequence: readonly string[] }
  | { readonly kind: 'candlesLit'; readonly count: number; readonly total: number }
  | { readonly kind: 'roomWarmed'; readonly warmth: number };

/** The Echo challenge in progress. `litCandles` and `warmth` never decrease (Req 8.5). */
export interface HallState {
  /** The item ids, the stems of the echo objects. */
  readonly items: readonly string[];
  /** The length of each round's sequence. */
  readonly lengths: readonly number[];
  readonly perRound: number;
  readonly totalCandles: number;
  readonly copy: HallCopy;
  /** The round in progress, from 0. */
  readonly round: number;
  /** The recall round, or null during the celebration after a round. */
  readonly recall: RecallState | null;
  readonly litCandles: number;
  /** 0 to 1, in steps of 1 over the number of rounds. */
  readonly warmth: number;
  /** Session time left in the celebration after a round, or 0. */
  readonly celebrateLeftMs: number;
  readonly done: boolean;
  readonly motion: MotionLevel;
  readonly rng: Rng;
}

/** What the player did in a frame: the selected target ids, a request for replay and "continue with help". */
export interface HallInput {
  readonly selected: readonly string[];
  readonly replay?: boolean;
  readonly help?: boolean;
}

/** The ids of the three echo objects, which are also their item ids and their target ids (Req 5.1). */
export function echoTargetIds(content: WhisperHallContent): readonly string[] {
  return content.echoes.objects.map((object) => object.stem);
}

/** A round's recall state: a sequence of the given length, drawn without repeats by the seeded generator (Req 6.2). */
function startRound(
  items: readonly string[],
  length: number,
  motion: MotionLevel,
  rng: Rng,
): { recall: RecallState; sequence: readonly string[]; rng: Rng } {
  const drawn = shuffle(items, rng);
  const sequence = drawn.items.slice(0, length);
  return { recall: createRecall(recallWindowsFor(motion), sequence), sequence, rng: drawn.rng };
}

/** The Echo challenge, ready to start: round 1 with its sequence drawn. The first step starts the first playback. */
export function startHall(content: WhisperHallContent, rng: Rng, motion: MotionLevel): HallState {
  const items = echoTargetIds(content);
  const first = startRound(items, content.rounds[0] ?? items.length, motion, rng);
  return {
    items,
    lengths: content.rounds,
    perRound: content.candles.perRound,
    totalCandles: content.candles.slots.length,
    copy: content.copy,
    round: 0,
    recall: first.recall,
    litCandles: 0,
    warmth: 0,
    celebrateLeftMs: 0,
    done: false,
    motion,
    rng: first.rng,
  };
}

/** The recall input of a frame: help first, then a replay, then the first echo object selected (Req 4.7, 7.5). */
function recallInputOf(state: HallState, input: HallInput): RecallInput | null {
  if (input.help === true) return { kind: 'helpRequested' };
  if (input.replay === true || input.selected.includes(REPLAY_TARGET_ID)) return { kind: 'replayRequested' };
  const item = input.selected.find((id) => state.items.includes(id));
  return item === undefined ? null : { kind: 'selected', itemId: item };
}

/** The celebration after a round: it counts down, and then the next round starts or the stage is done (Req 6.5, 6.6). */
function celebrate(state: HallState, dtMs: number): { state: HallState; events: HallEvent[]; completed: boolean } {
  const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  const left = state.celebrateLeftMs - dt;
  if (left > 0) return { state: { ...state, celebrateLeftMs: left }, events: [], completed: false };
  const round = state.round + 1;
  if (round >= state.lengths.length) return { state: { ...state, celebrateLeftMs: 0, done: true }, events: [], completed: true };
  const next = startRound(state.items, state.lengths[round] ?? state.items.length, state.motion, state.rng);
  return {
    state: { ...state, round, recall: next.recall, celebrateLeftMs: 0, rng: next.rng },
    events: [{ kind: 'roundStarted', round, sequence: next.sequence }],
    completed: false,
  };
}

/**
 * One step of the Echo challenge. The recall primitive runs the round. A completed round lights its candles and warms the
 * room, and starts the celebration. `completed` is true once, when the celebration after the last round ends (Req 6.6).
 */
export function stepHall(
  state: HallState,
  input: HallInput,
  dtMs: number,
): { state: HallState; events: readonly HallEvent[]; completed: boolean } {
  if (state.done) return { state, events: [], completed: false };
  if (state.recall === null) return celebrate(state, dtMs);
  const result = stepRecall(state.recall, recallInputOf(state, input), dtMs);
  const events: HallEvent[] = [...result.events];
  let next: HallState = { ...state, recall: result.state };
  if (result.events.some((event) => event.kind === 'roundCompleted')) {
    const lit = Math.min(state.totalCandles, state.litCandles + state.perRound);
    const warmth = Math.max(state.warmth, (state.round + 1) / state.lengths.length);
    events.push({ kind: 'candlesLit', count: lit - state.litCandles, total: lit }, { kind: 'roomWarmed', warmth });
    next = { ...next, recall: null, litCandles: lit, warmth, celebrateLeftMs: HALL_TUNING.celebrateMs };
  }
  return { state: next, events, completed: false };
}

/**
 * The item whose cue is on now in the playback: its note sounds and its light shows (Req 9.4). It is the item announced last,
 * for the length of one item, and null in the lead-in, in the gap between two items and outside the playback.
 */
export function hallCueOf(state: HallState): string | null {
  const recall = state.recall;
  if (recall === null || recall.phase !== 'playback' || recall.played === 0) return null;
  const { itemMs, gapMs, leadInMs } = recall.windows;
  const index = recall.played - 1;
  const since = recall.elapsedMs - (leadInMs + index * (itemMs + gapMs));
  return since < itemMs ? (recall.sequence[index] ?? null) : null;
}

/** The copy key of the line due now, or null: watch during the playback, the hint after a mistake, then "your turn". */
export function hallLineKey(state: HallState): string | null {
  const recall = state.recall;
  if (state.done || recall === null) return null;
  switch (recall.phase) {
    case 'starting':
    case 'leadIn':
    case 'playback':
      return recall.hint ? state.copy.mistake : state.copy.watch;
    case 'yourTurn':
      return state.copy.yourTurn;
    case 'finished':
      return null;
  }
}
