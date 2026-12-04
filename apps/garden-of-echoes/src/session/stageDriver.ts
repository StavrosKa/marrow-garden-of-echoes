// The per-frame glue of a garden session (garden-level design 2.7, 3 steps 5 to 8; requirements 1.4, 5, 7, 8, 12.1,
// 19). Pure: stepGarden takes the state and one frame, and returns the next state and the effects. The clocks, the
// pointers and the browser stay outside, in the UI. The driver keeps no timer of its own (Req 7.7).
//
// Help reads: the help levels are read once per round, by placeRound at the round's placement (Req 12.1). The driver
// keeps the placement and never reads the levels again, so a change during a round does not reach it. A round is a
// lantern round, a whisper spirit round, or the path choice of Whisper Glade (a second round with its own placement).
import {
  createDwell,
  createHelp,
  dwellView,
  stepDwell,
  stepHelp,
  TUNING,
  type DwellState,
  type HelpEvent,
  type HelpFlags,
  type HelpOutput,
  type HelpState,
  type HitArea,
  type MotionLevel,
  type PointerInput,
  type Tuning,
  type Vec2,
} from 'marrow/core';
import { ATTENTION_TUNING, nextUnit, seedRng, shuffle, type AttentionEvent, type Rng } from 'marrow/challenges';
import { screenToWorld, targetScreen, TUNING as WORLD_TUNING, type LayerRef, type ProjectionFrame, type View, type WorldPoint } from 'world-view';
import { INTERACTION_LAYER } from '../scene/forestLayers';
import { LANTERN_COUNT, type LanternGladeContent } from '../stages/lantern-glade/content';
import { activeLanternIds, createLanternGlade, lineKey as lanternLineKey, stepLanternGlade, targetIdOf, type LanternState } from '../stages/lantern-glade/rules';
import { placeRound, TARGET_RADIUS_SCALE, type PlaceRoundInput, type PlacedRound } from '../stages/shared/placeRound';
import type { SlotSpec } from '../stages/shared/slots';
import type { BloomContent, BloomCopy } from '../stages/bloom/content';
import { BLOOM_TUNING } from '../stages/bloom/tuning';
import { EMPTY_GARDEN, insideGarden, type Garden, type GardenPoint } from '../stages/bloom/garden';
import { chooseArea, controlsClearOf, gardenPointOf, type AreaRect } from '../stages/bloom/placement';
import {
  activeControls,
  createBloom,
  drawingPointOf,
  stepBloom,
  strokeOpen,
  type BloomEvent,
  type BloomSelection,
  type BloomState,
  type ControlId,
} from '../stages/bloom/rules';
import type { WhisperGladeContent } from '../stages/whisper-glade/content';
import { PATH_TARGET_IDS, type PathOption } from '../stages/whisper-glade/pathChoice';
import type { WhisperHallContent } from '../stages/whisper-hall/content';
import {
  createDoor,
  hallCueOf,
  hallLineKey,
  REPLAY_TARGET_ID,
  startHall,
  stepDoor,
  stepHall,
  type DoorState,
  type HallEvent,
  type HallState,
} from '../stages/whisper-hall/rules';
import {
  lineKey as whisperLineKey,
  presentedTargetId,
  spiritTargetId,
  startWhisperGlade,
  stepWhisperGlade,
  type WhisperState,
} from '../stages/whisper-glade/rules';
import { createSession, stepSession, targetsActive, travelDistanceOf, type JourneySegments, type SessionEffect, type SessionEvent, type SessionState, type Suspension } from './machine';
import type { StageId } from './stageOrder';

/** Motor steps are allowed in every round of this spec, so the motor axis can rise when a round has enough difficulties. */
const MOTOR_STEP_ALLOWED = true;
/** The stage seed of Bloom is a draw of the session generator scaled to an unsigned 32-bit integer. */
const BLOOM_SEED_RANGE = 2 ** 32;
/** The seed of a session when the caller gives none. Tests and the simulator pass their own (Req 19). */
export const DEFAULT_SEED = 42;


/** The shape that marks a whisper target: a blue drop or a gold leaf (Req 5.6), or one of the two path options (Req 8.1). */
export type WhisperShape = 'drop' | 'leaf' | PathOption;

/** The shape of a hall target: an echo object, or the replay target (hall-level Req 5.1, 5.6). */
export type HallShape = 'echo' | 'replay';

/** The shape of a Bloom control: the control it is now (bloom-garden design section 8.3). */
export type BloomShape = ControlId;

/** The four control places of Bloom. Draw and Stop share one, Undo and "Keep it" one, Save and "Clear it" one. */
export type BloomRole = 'draw' | 'undo' | 'reset' | 'save';
export const BLOOM_ROLES: readonly BloomRole[] = ['draw', 'undo', 'reset', 'save'];

/** The place of each control (design section 6, "Active controls"). */
export function roleOf(control: ControlId): BloomRole {
  switch (control) {
    case 'draw':
    case 'stop':
      return 'draw';
    case 'undo':
    case 'resetKeep':
      return 'undo';
    case 'reset':
      return 'reset';
    case 'save':
    case 'resetClear':
      return 'save';
  }
}

/** The target id of a Bloom control. */
export const bloomTargetId = (control: ControlId): string => `bloom:${control}`;
const BLOOM_PREFIX = 'bloom:';
const CONTROL_IDS: readonly ControlId[] = ['draw', 'stop', 'undo', 'reset', 'save', 'resetKeep', 'resetClear'];
/** The control of a Bloom target id, or null for another id. */
export function controlOf(targetId: string): ControlId | null {
  if (!targetId.startsWith(BLOOM_PREFIX)) return null;
  const control = targetId.slice(BLOOM_PREFIX.length) as ControlId;
  return CONTROL_IDS.includes(control) ? control : null;
}

/** One target of Whisper Glade: its id, its point on the interaction layer (the same object placeRound returns) and its shape. */
export interface WhisperTarget {
  readonly id: string;
  readonly point: WorldPoint;
  readonly shape: WhisperShape;
}

export interface GardenContent {
  readonly lantern: LanternGladeContent;
  readonly whisper: WhisperGladeContent;
  readonly hall: WhisperHallContent;
  readonly bloom: BloomContent;
}

/** The comfort of the wrists that serve the input, and the frame it is measured in (Req 20.3). */
export interface PlacementReach {
  readonly grids: PlaceRoundInput['grids'];
  readonly activeWrists: PlaceRoundInput['activeWrists'];
  readonly mapping: PlaceRoundInput['mapping'];
  readonly frame: ProjectionFrame;
}

/** What a session needs and does not change during a run. */
export interface GardenEnv {
  readonly content: GardenContent;
  readonly reach: PlacementReach;
  /** The saved garden, loaded once at start (bloom-garden design section 7.2). Left out, Bloom starts empty. */
  readonly garden?: Garden;
}

/** The stage in progress. Each kind keeps its rule and the number of its round, which makes its activation ids. */
export type ActiveStage =
  | { readonly kind: 'lantern'; readonly id: 'lantern-glade'; readonly rule: LanternState; readonly round: number }
  | {
      readonly kind: 'whisper';
      readonly id: 'whisper-glade';
      readonly rule: WhisperState;
      /** The spirit and path targets, each with the point it is placed at. The placement holds the same point objects. */
      readonly targets: readonly WhisperTarget[];
      readonly round: number;
    }
  /** The door target in front of the hall (hall-level Req 1). */
  | { readonly kind: 'hall-door'; readonly id: 'whisper-hall'; readonly rule: DoorState; readonly copy: string; readonly round: number }
  /** The Echo challenge. The roles hold the placed points of the three echo objects and of the replay target, by identity. */
  | { readonly kind: 'hall'; readonly id: 'whisper-hall'; readonly rule: HallState; readonly roles: HallRoles; readonly round: number }
  /** Bloom (bloom-garden design section 7.2): the rule, the chosen drawing area, and the point of each control place. */
  | {
      readonly kind: 'bloom';
      readonly id: 'bloom';
      readonly rule: BloomState;
      readonly area: AreaRect;
      readonly controls: Readonly<Record<BloomRole, WorldPoint>>;
      readonly copy: BloomCopy;
      readonly round: number;
    };

/** The placed world points of the hall's targets: the three echo objects in the order of their stems, and the replay target. */
export interface HallRoles {
  readonly echoes: readonly WorldPoint[];
  readonly replay: WorldPoint;
}

export interface GardenState {
  readonly session: SessionState;
  readonly help: HelpState;
  readonly dwell: DwellState;
  readonly stage: ActiveStage | null;
  /** The placement of the round in progress, kept until the next round. Null before the first round (Req 12.1). */
  readonly placed: PlacedRound | null;
  /** Whether a pointer holds an active target, from the last step (design 3 step 7, dwellActive). */
  readonly dwellActive: boolean;
  /** True during an attention demonstration, which is not a presentation (design 3 step 8, playbackActive). */
  readonly playback: boolean;
  /** The number of rounds placed. */
  readonly rounds: number;
  /** The seeded generator of the session. It orders the whisper blocks (Req 5.5), and it is kept in the state (Req 19). */
  readonly rng: Rng;
  /** The head view: the live offset, and the offset the interaction layer uses (garden-level 11.7, steering 8). */
  readonly view: ViewState;
  /**
   * The next lantern waits: it shares its point with the lit one, and a valid pointer is inside that point's circle (garden-
   * level 10.5, commit A). It is set on each frame, before the dwell, from the frame's pointers.
   */
  readonly lanternGate: boolean;
  /**
   * The hall targets that wait: a valid pointer was inside their circle when the player's turn opened, so they activate only
   * after it has left (hall-level Req 4.6, design 2.5). Plain data, so the state stays comparable.
   */
  readonly hallGate: readonly string[];
  /**
   * The Bloom control places that wait: a valid pointer was inside them when a control was selected, so the control now in
   * that place (Stop after Draw) activates only after the hand has left (owner decision of 2026-11-30).
   */
  readonly bloomGate: readonly BloomRole[];
}

/**
 * The head view of the garden. The interaction layer (the targets) and the decorative layers read the head differently:
 * while a dwell is in progress the interaction offset is held at the value it had when the dwell began, and it eases back
 * to the live value over headEaseToCentreMs once the dwell ends (steering 8, view lock). The decorative layers always use
 * the live offset.
 */
export interface ViewState {
  /** The live head offset of the latest frame, after the motion scale. */
  readonly live: Vec2;
  /** The offset the interaction layer used in the latest frame: its hit areas and its drawn discs. */
  readonly interaction: Vec2;
  /** The offset held for the dwell in progress, or null. */
  readonly held: Vec2 | null;
  /** The ease back to the live value after a dwell, or null. */
  readonly ease: { readonly from: Vec2; readonly elapsedMs: number } | null;
}

/** One frame of input. The times are the clocks' outputs (Req 7.7): the driver adds no time of its own. */
export interface GardenFrame {
  readonly event: SessionEvent | null;
  /** The presence delta, for the dwell timers (Req 16.1). */
  readonly presenceDt: number;
  /** The session delta, for travel and the stage rules (design 3 step 2). */
  readonly sessionDt: number;
  readonly motion: MotionLevel;
  readonly suspension: Suspension;
  /** This frame's pointers for dwell. A pointer that is not valid counts as an invalid pointer (marrow Req 17.3). */
  readonly pointers: readonly PointerInput[];
  /** "Continue with help" was pressed this frame. Nothing in the UI sets it yet (Pause is task 11). */
  readonly helpRequested?: boolean;
  /** The live head offset of this frame, already scaled by the motion level. Left out, the head is at rest. */
  readonly head?: Vec2;
  /** Bloom controls pressed by key this frame, which act at once: Stop/Finish (bloom-garden Req 2.7). */
  readonly keyControls?: readonly ControlId[];
  /** The keyboard's "Draw a line" was pressed this frame (bloom-garden Req 10.2). */
  readonly keyLine?: boolean;
}

export type GardenEffect =
  | { readonly kind: 'session'; readonly effect: SessionEffect }
  | { readonly kind: 'lanternLit'; readonly index: number; readonly note: string }
  | { readonly kind: 'attention'; readonly event: AttentionEvent }
  | { readonly kind: 'pathChosen'; readonly option: PathOption }
  | { readonly kind: 'help'; readonly output: HelpOutput }
  | { readonly kind: 'noSlot' }
  /** One event of the Echo challenge, as the rule gives it (hall-level design 2.5). */
  | { readonly kind: 'hall'; readonly event: HallEvent }
  /** A note of the hall sounds and shows its cue: in the playback, or when the player enters it (Req 9.4). */
  | { readonly kind: 'echoCue'; readonly index: number; readonly source: 'playback' | 'entry' }
  | { readonly kind: 'candlesLit'; readonly count: number; readonly total: number }
  | { readonly kind: 'roomWarmed'; readonly warmth: number }
  /** One event of the Bloom rule (bloom-garden design section 6). */
  | { readonly kind: 'bloom'; readonly event: BloomEvent };

export interface GardenStep {
  readonly state: GardenState;
  readonly effects: readonly GardenEffect[];
}

/** The help events of one attention event, in the order design 3 step 8 gives (Req 7, 19.1). */
export function helpEventsOf(event: AttentionEvent, flags: HelpFlags): HelpEvent[] {
  switch (event.kind) {
    case 'presentationStarted':
      return [{ kind: 'roundStarted', steps: 1, ...flags }];
    case 'mistake':
      // A select window that ends without a dwell is a motor difficulty. A dwell on a let-pass is a cognitive one.
      return [{ kind: 'difficulty', axis: event.reason === 'windowEnded' ? 'motor' : 'cognitive', ...flags }];
    case 'presentationCompleted': {
      const finish: HelpEvent = event.byHelp ? { kind: 'continueWithHelp', ...flags } : { kind: 'stepCompleted', ...flags };
      return [finish, { kind: 'roundEnded', motorStepAllowed: MOTOR_STEP_ALLOWED, ...flags }];
    }
    default:
      return [];
  }
}

/** Whether a demonstration is on after an attention event: it starts one, and the next presentation ends it (Req 5.3). */
export function playbackAfter(event: AttentionEvent, previous: boolean): boolean {
  if (event.kind === 'demonstrationStarted') return true;
  if (event.kind === 'presentationStarted' || event.kind === 'roundFinished') return false;
  return previous;
}

/**
 * The help events of one event of the Echo challenge (hall-level design 2.5). A round starts with its length as its steps, a
 * wrong item is a cognitive difficulty, each correct entry is a step, a help step is "continue with help", and a completed
 * round ends the round (a mistake never removes progress, Req 7.1).
 */
export function helpEventsOfHall(event: HallEvent, flags: HelpFlags): HelpEvent[] {
  switch (event.kind) {
    case 'roundStarted':
      return [{ kind: 'roundStarted', steps: event.sequence.length, ...flags }];
    case 'mistake':
      return [{ kind: 'difficulty', axis: 'cognitive', ...flags }];
    case 'entered':
      return [{ kind: 'stepCompleted', ...flags }];
    case 'helpStep':
      return [{ kind: 'continueWithHelp', ...flags }];
    case 'roundCompleted':
      return [{ kind: 'roundEnded', motorStepAllowed: MOTOR_STEP_ALLOWED, ...flags }];
    default:
      return [];
  }
}

/** Whether the hall's playback is on after an event: it starts with the playback and ends when the turn opens or the round does. */
export function hallPlaybackAfter(event: HallEvent, previous: boolean): boolean {
  if (event.kind === 'playbackStarted') return true;
  if (event.kind === 'yourTurn' || event.kind === 'roundCompleted') return false;
  return previous;
}

/** Runs help events through the policy in order, and returns the new policy state with the outputs. */
export function applyHelp(help: HelpState, events: readonly HelpEvent[]): { help: HelpState; outputs: HelpOutput[] } {
  let state = help;
  const outputs: HelpOutput[] = [];
  for (const event of events) {
    const step = stepHelp(state, event);
    state = step.state;
    outputs.push(...step.outputs);
  }
  return { help: state, outputs };
}

/**
 * The pointers the dwell sees in a frame (garden-level 13.3, approved): while a tracking hold is on, no pointer is valid, so
 * the owner of a dwell is Invalid and its progress stays frozen (interaction-invariants.md, Invalid). The hold ends in
 * marrow's own tracking, after 1 s of valid tracking.
 */
export function pointersAfterHold(pointers: readonly PointerInput[], holdActive: boolean): PointerInput[] {
  if (!holdActive) return [...pointers];
  return pointers.map((pointer) => ({ wrist: pointer.wrist, valid: false }));
}

/** The head offset at rest. Written with literal zeros, so it is never -0. */
export const CENTRE_HEAD: Vec2 = Object.freeze({ x: 0, y: 0 });

/** A head view at rest: no offset, nothing held, no ease. */
export function createView(): ViewState {
  return { live: CENTRE_HEAD, interaction: CENTRE_HEAD, held: null, ease: null };
}

/**
 * The interaction layer's head offset for a frame (steering 8, view lock). While a dwell holds an offset, that offset is
 * used. After a dwell, the offset eases from the held value to the live one over headEaseToCentreMs, linearly. Otherwise
 * the offset is the live one. The live value is returned as it is, so no -0 appears.
 */
export function interactionHeadOf(view: ViewState, live: Vec2): Vec2 {
  if (view.held !== null) return view.held;
  if (view.ease === null) return live;
  const t = Math.min(view.ease.elapsedMs / TUNING.headEaseToCentreMs, 1);
  if (t >= 1) return live;
  const remaining = 1 - t;
  return { x: live.x + (view.ease.from.x - live.x) * remaining, y: live.y + (view.ease.from.y - live.y) * remaining };
}

/**
 * The head view after a frame. A dwell in progress holds the interaction offset of the frame it began in. When the dwell
 * ends, the held offset starts an ease to the live value, which runs on the presence clock (steering 8, view lock).
 */
export function stepView(view: ViewState, live: Vec2, interaction: Vec2, dwellActive: boolean, presenceDt: number): ViewState {
  if (dwellActive) return { live, interaction, held: view.held ?? interaction, ease: null };
  if (view.held !== null) return { live, interaction, held: null, ease: { from: view.held, elapsedMs: 0 } };
  if (view.ease === null) return { live, interaction, held: null, ease: null };
  const dt = Number.isFinite(presenceDt) && presenceDt > 0 ? presenceDt : 0;
  const elapsedMs = view.ease.elapsedMs + dt;
  const ease = elapsedMs >= TUNING.headEaseToCentreMs ? null : { from: view.ease.from, elapsedMs };
  return { live, interaction, held: null, ease };
}

/** A session at SETUP, with no stage, no dwell, the default help levels and the seeded generator. */
export function createGarden(segments: JourneySegments, seed: number = DEFAULT_SEED, tuning: Tuning = TUNING): GardenState {
  return {
    session: createSession(segments),
    help: createHelp(tuning),
    dwell: createDwell(tuning),
    stage: null,
    placed: null,
    dwellActive: false,
    playback: false,
    rounds: 0,
    rng: seedRng(seed),
    view: createView(),
    lanternGate: false,
    hallGate: [],
    bloomGate: [],
  };
}

/** The view of a frame: the session's travel distance and the head offset the caller gives (at rest by default). */
export function viewOf(session: SessionState, head: Vec2 = CENTRE_HEAD): View {
  return { travel: travelDistanceOf(session), head };
}

/** The layer of the interaction targets of the forest table: the lanterns and the whisper targets (Req 2.4). */
const FOREST_INTERACTION: LayerRef = {
  depth: INTERACTION_LAYER.depth,
  anchor: INTERACTION_LAYER.anchor,
  factor: WORLD_TUNING.interactionFactor,
};

/** An authored slot as a point of the interaction layer (the layer of the forest table). */
export function interactionPoint(slot: SlotSpec): WorldPoint {
  return { x: slot.x, y: slot.y, ...FOREST_INTERACTION };
}

/**
 * A placeholder slot as a point of its own layer. Its depth and anchor are the slot's, so the slot is at scale 1 at its
 * activation travel (its anchor) and the screen position is (x, y) there (Req 9.1, 9.2). The forest layer would give
 * another scale, which is wrong for a slot that is placed after the travel has moved on.
 */
export function placeholderLayerOf(slot: SlotSpec): LayerRef {
  return { depth: slot.depth, anchor: slot.anchor, factor: WORLD_TUNING.interactionFactor };
}

/** The point of a placeholder slot, on its own layer (see placeholderLayerOf). */
export function placeholderPointOf(slot: SlotSpec): WorldPoint {
  return { x: slot.x, y: slot.y, ...placeholderLayerOf(slot) };
}

/** The flags that every help event of a frame carries (Req 19.1). */
function flagsOf(state: GardenState): HelpFlags {
  return { dwellActive: state.dwellActive, playbackActive: state.playback };
}

/** Runs help events through the policy and records each output as an effect. */
function helpStep(state: GardenState, events: readonly HelpEvent[], effects: GardenEffect[]): GardenState {
  const step = applyHelp(state.help, events);
  for (const output of step.outputs) effects.push({ kind: 'help', output });
  return { ...state, help: step.help };
}

/**
 * The one placement of a round (design 2.8). It reads the help levels through placeRound, and nowhere else. The points
 * are the caller's objects, and placeRound returns the same objects, so a target finds its place by identity.
 */
function placeOn(
  env: GardenEnv,
  state: GardenState,
  points: readonly WorldPoint[],
  n: number,
  layer: LayerRef = FOREST_INTERACTION,
  snapshot?: PlacedRound['snapshot'],
  // Every target of the game has half the help level's hit radius (owner's request, 2026-12-03).
  radiusScale: number = TARGET_RADIUS_SCALE.small,
): PlacedRound {
  return placeRound({
    worldSlots: points,
    n,
    help: state.help,
    grids: env.reach.grids,
    activeWrists: env.reach.activeWrists,
    mapping: env.reach.mapping,
    view: viewOf(state.session),
    frame: env.reach.frame,
    layer,
    bandY: ATTENTION_TUNING.restingBandY,
    core: TUNING,
    radiusScale,
    ...(snapshot === undefined ? {} : { snapshot }),
  });
}

/**
 * The targets of Whisper Glade: the two spirits, then the two path options at their slots. The spirits start at their first
 * two candidate spots; placeSpirits moves them to random spots before each appearance.
 */
function whisperTargetsOf(content: WhisperGladeContent): WhisperTarget[] {
  const spirits = content.spirits.flatMap((spirit, index) => {
    const slot = content.spiritSlots[index];
    return slot === undefined ? [] : [{ id: spiritTargetId(spirit.stem), point: interactionPoint(slot), shape: spirit.shape }];
  });
  return [
    ...spirits,
    { id: PATH_TARGET_IDS.fireflies, point: interactionPoint(content.pathSlots.fireflies), shape: 'fireflies' as const },
    { id: PATH_TARGET_IDS.candles, point: interactionPoint(content.pathSlots.candles), shape: 'candles' as const },
  ];
}

/**
 * Places the two spirits at random spots (owner's request, 2026-12-03): the candidate spots are shuffled with the session's
 * seeded generator, and placeRound takes the first two that the player reaches and that lie apart. Each spirit target
 * gets its point, so the hit test finds it by identity as before. A placement inside a round keeps the round's snapshot
 * (Req 12.1). Null when there are not two distinct reachable spots.
 */
function placeSpirits(
  env: GardenEnv,
  state: GardenState,
  targets: readonly WhisperTarget[],
  snapshot?: PlacedRound['snapshot'],
): { targets: WhisperTarget[]; placed: PlacedRound; rng: Rng } | null {
  const spots = shuffle(env.content.whisper.spiritSlots.map(interactionPoint), state.rng);
  const spirits = spiritTargetsOf(targets);
  const placed = placeOn(env, state, spots.items, spirits.length, FOREST_INTERACTION, snapshot, TARGET_RADIUS_SCALE.spirit);
  if (placed.kind !== 'simultaneous') return null;
  const moved = targets.map((target) => {
    const index = spirits.indexOf(target);
    const point = index < 0 ? undefined : placed.points[index];
    return point === undefined ? target : { ...target, point };
  });
  return { targets: moved, placed, rng: spots.rng };
}

/** The spirit targets of a whisper stage (the ones that are not path options). */
function spiritTargetsOf(targets: readonly WhisperTarget[]): WhisperTarget[] {
  return targets.filter((target) => target.shape === 'drop' || target.shape === 'leaf');
}

/** The path targets of a whisper stage. */
function pathTargetsOf(targets: readonly WhisperTarget[]): WhisperTarget[] {
  return targets.filter((target) => target.shape === 'fireflies' || target.shape === 'candles');
}

/**
 * Starts the stage of a `stageActivated` effect (design 3 step 5). A lantern stage is placed here through placeRound, and
 * a whisper stage places its two spirits in the same way. The placement is kept for the round (Req 12.1). That is the
 * only read of the help levels for a round.
 */
function activate(env: GardenEnv, state: GardenState, id: StageId, frame: GardenFrame, effects: GardenEffect[]): GardenState {
  const round = state.rounds + 1;
  if (id === 'lantern-glade') {
    const placed = placeOn(env, state, env.content.lantern.slots.map(interactionPoint), LANTERN_COUNT);
    if (placed.kind === 'none') {
      effects.push({ kind: 'noSlot' });
      return { ...state, stage: null, placed: null, rounds: round };
    }
    const next: GardenState = {
      ...state,
      stage: { kind: 'lantern', id, rule: createLanternGlade(env.content.lantern, placed, frame.motion), round },
      placed,
      rounds: round,
    };
    return helpStep(next, [{ kind: 'roundStarted', steps: LANTERN_COUNT, ...flagsOf(next) }], effects);
  }
  if (id === 'whisper-glade') {
    const content = env.content.whisper;
    const targets = whisperTargetsOf(content);
    const started = startWhisperGlade(content, state.rng, frame.motion);
    const spirits = placeSpirits(env, { ...state, rng: started.rng }, targets);
    // Two spirit positions need two distinct points (Req 5.1, garden-level 10.6 as approved): otherwise no usable slot.
    if (spirits === null) {
      effects.push({ kind: 'noSlot' });
      return { ...state, stage: null, placed: null, rounds: round, rng: started.rng };
    }
    return {
      ...state,
      stage: { kind: 'whisper', id, rule: started.state, targets: spirits.targets, round },
      placed: spirits.placed,
      rounds: round,
      rng: spirits.rng,
    };
  }
  if (id === 'whisper-hall') return activateHall(env, state, frame, effects);
  return activateBloom(env, state, effects);
}

/**
 * Starts Bloom (bloom-garden design section 7.4; Req 1.5, 1.6). The largest drawing area that one active wrist reaches whole
 * is chosen first; then the four controls are placed through placeRound into the slots that keep clear of it. No area, or
 * fewer than four places, gives the no-slot screen. The stage's seed is the next draw of the session's generator.
 */
function activateBloom(env: GardenEnv, state: GardenState, effects: GardenEffect[]): GardenState {
  const round = state.rounds + 1;
  const content = env.content.bloom;
  const layer: LayerRef = { ...content.layer, factor: WORLD_TUNING.interactionFactor };
  const travel = travelDistanceOf(state.session);
  const reach = { ...env.reach, travel, core: TUNING };
  const area = chooseArea(content.areas, layer, reach);
  const slots = area === null ? [] : controlsClearOf(area, content.controls.map((c) => ({ x: c.x, y: c.y, ...layer })), reach);
  const placed = area === null ? null : placeOn(env, state, slots, BLOOM_ROLES.length, layer);
  if (area === null || placed === null || placed.kind !== 'simultaneous' || placed.points.length < BLOOM_ROLES.length) {
    effects.push({ kind: 'noSlot' });
    return { ...state, stage: null, placed: null, rounds: round };
  }
  // The roles follow the authored order of the chosen slots: Draw first, then Undo, Reset and Save.
  const chosen = [...placed.points].sort((a, b) => slots.indexOf(a) - slots.indexOf(b));
  const controls = Object.fromEntries(BLOOM_ROLES.map((role, i) => [role, chosen[i] as WorldPoint])) as Record<BloomRole, WorldPoint>;
  const draw = nextUnit(state.rng);
  const rule = createBloom(env.garden ?? EMPTY_GARDEN, Math.floor(draw.value * BLOOM_SEED_RANGE));
  return { ...state, stage: { kind: 'bloom', id: 'bloom', rule, area, controls, copy: content.copy, round }, placed, rounds: round, rng: draw.rng, bloomGate: [] };
}

/**
 * Places the door target when the session stops in front of the hall door (hall-level Req 1.1, 1.2). The door slot is
 * anchored at the travel where the stop is, so its depth scale is 1 there. No usable slot gives the no-slot screen.
 */
function placeDoor(env: GardenEnv, state: GardenState, effects: GardenEffect[], rule: DoorState = createDoor()): GardenState {
  const round = state.rounds + 1;
  const step = doorStepOf(env.content.hall, rule);
  const placed = placeOn(env, state, [placeholderPointOf(step.slot)], 1, placeholderLayerOf(step.slot));
  if (placed.kind === 'none') {
    effects.push({ kind: 'noSlot' });
    return { ...state, stage: null, placed: null, rounds: round };
  }
  return {
    ...state,
    stage: { kind: 'hall-door', id: 'whisper-hall', rule, copy: step.copy, round },
    placed,
    rounds: round,
  };
}

/** The slot and line of the step in front of the hall: the stone arch first, then the door handle (owner, 2026-12-04). */
export function doorStepOf(content: WhisperHallContent, rule: DoorState): WhisperHallContent['door'] {
  return rule.phase === 'arch' ? content.arch : content.door;
}

/**
 * Starts the Echo challenge when the door travel has arrived (hall-level Req 5.1 to 5.5). The three echo objects and the
 * replay target are placed at once into the comfort region, from the authored candidate slots. The roles follow the authored
 * order of the chosen slots: the three lowest are the echo objects, in the order of their stems, and the highest is the
 * replay target. This is the only read of the help levels for the stage, and the points stay for both rounds.
 */
function activateHall(env: GardenEnv, state: GardenState, frame: GardenFrame, effects: GardenEffect[]): GardenState {
  const round = state.rounds + 1;
  const content = env.content.hall;
  const candidates = content.echoes.slots.map(placeholderPointOf);
  const first = content.echoes.slots[0];
  if (first === undefined) throw new Error('whisper-hall: the content has no echo slot');
  const shown = content.echoes.objects.length + 1;
  const placed = placeOn(env, state, candidates, shown, placeholderLayerOf(first));
  // The echo objects and the replay target are shown together, so they need four distinct points (Req 5.1, 5.3).
  if (placed.kind !== 'simultaneous' || placed.points.length < shown) {
    effects.push({ kind: 'noSlot' });
    return { ...state, stage: null, placed: null, rounds: round };
  }
  const chosen = placed.points
    .map((point) => ({ point, order: candidates.indexOf(point) }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.point);
  const replay = chosen[chosen.length - 1];
  if (replay === undefined) throw new Error('whisper-hall: no replay point');
  const hall = startHall(content, state.rng, frame.motion);
  const next: GardenState = {
    ...state,
    stage: { kind: 'hall', id: 'whisper-hall', rule: hall, roles: { echoes: chosen.slice(0, chosen.length - 1), replay }, round },
    placed,
    rounds: round,
    rng: hall.rng,
    hallGate: [],
  };
  return helpStep(next, [{ kind: 'roundStarted', steps: hall.recall?.sequence.length ?? 0, ...flagsOf(next) }], effects);
}

/**
 * The hall targets that have a valid pointer inside their circle, at the head view of the frame. The player's turn latches
 * them (hall-level Req 4.6): a target in this list waits until the pointer has left it.
 */
function hallInsideIds(state: GardenState, pointers: readonly PointerInput[], frame: ProjectionFrame, head: Vec2): string[] {
  const stage = state.stage;
  const placed = state.placed;
  if (stage === null || stage.kind !== 'hall' || placed === null) return [];
  const view = viewOf(state.session, head);
  const ids = [...stage.rule.items, REPLAY_TARGET_ID];
  return ids.filter((id) => {
    const found = placedTargetOf(state, id);
    if (found === null) return false;
    const screen = targetScreen(found.point, placed.snapshot.radius, view, frame, WORLD_TUNING);
    if (screen === null) return false;
    return pointers.some(
      (pointer) => pointer.valid && Math.hypot(pointer.pos.x - screen.position.x, pointer.pos.y - screen.position.y) <= screen.radius,
    );
  });
}

/**
 * The events of one step of the Echo challenge, in order: each is an effect, its cue and candle effects follow it, its help
 * events run through the policy, and the playback flag follows the events (hall-level design 2.5).
 */
function hallStep(state: GardenState, events: readonly HallEvent[], effects: GardenEffect[]): GardenState {
  const stage = state.stage;
  if (stage === null || stage.kind !== 'hall') return state;
  let next = state;
  for (const event of events) {
    effects.push({ kind: 'hall', event });
    if (event.kind === 'itemPlayed') effects.push({ kind: 'echoCue', index: stage.rule.items.indexOf(event.itemId), source: 'playback' });
    if (event.kind === 'entered') effects.push({ kind: 'echoCue', index: stage.rule.items.indexOf(event.itemId), source: 'entry' });
    if (event.kind === 'candlesLit') effects.push({ kind: 'candlesLit', count: event.count, total: event.total });
    if (event.kind === 'roomWarmed') effects.push({ kind: 'roomWarmed', warmth: event.warmth });
    next = { ...next, playback: hallPlaybackAfter(event, next.playback) };
    next = helpStep(next, helpEventsOfHall(event, flagsOf(next)), effects);
  }
  return next;
}

/** The door in front of a gated travel opens (hall-level Req 1.5). The session refuses it under a flag or in another phase. */
function openDoor(
  state: GardenState,
  input: { dtMs: number; motion: MotionLevel; suspension: Suspension },
  effects: GardenEffect[],
): GardenState {
  const step = stepSession(state.session, { kind: 'doorOpened' }, input);
  for (const effect of step.effects) effects.push({ kind: 'session', effect });
  return { ...state, session: step.state };
}

/**
 * Places the path options, the second round of Whisper Glade (Req 8.1). It runs once, when the attention round ends. The
 * placement reads the help levels through placeRound, as the first round did.
 */
function placePath(env: GardenEnv, state: GardenState, effects: GardenEffect[]): GardenState {
  if (state.stage === null || state.stage.kind !== 'whisper') return state;
  const paths = pathTargetsOf(state.stage.targets).map((target) => target.point);
  const placed = placeOn(env, state, paths, paths.length);
  const rounds = state.rounds + 1;
  // The two path options are shown together, so they need two distinct points (Req 8.1, garden-level 10.6 as approved).
  if (placed.kind !== 'simultaneous') {
    effects.push({ kind: 'noSlot' });
    return { ...state, placed: null, rounds };
  }
  return { ...state, placed, rounds };
}

/**
 * Whether the next lantern waits (garden-level 10.5, commit A). A reused point is one that the next lantern shares with the
 * lit one. There the next lantern activates only after no valid pointer is inside the circle of that point, so a hand that
 * holds still never lights it. The circle is the one the hit test uses, at the head view of the frame.
 */
function lanternGateOf(state: GardenState, pointers: readonly PointerInput[], frame: ProjectionFrame, head: Vec2): boolean {
  const stage = state.stage;
  const placed = state.placed;
  if (stage === null || stage.kind !== 'lantern' || placed === null) return false;
  const next = stage.rule.next;
  const litPoint = placed.points[next - 1];
  if (next < 1 || litPoint === undefined || placed.points[next] !== litPoint) return false;
  const screen = targetScreen(litPoint, placed.snapshot.radius, viewOf(state.session, head), frame, WORLD_TUNING);
  if (screen === null) return false;
  return pointers.some(
    (pointer) =>
      pointer.valid && Math.hypot(pointer.pos.x - screen.position.x, pointer.pos.y - screen.position.y) <= screen.radius,
  );
}

/**
 * The lantern indices drawn in a lantern round (commit A). Each point is drawn once: the active lantern first, then the lit
 * ones, then the rest. So a lantern that reuses a point is drawn as the active one, not under the lit one, and no two drawn
 * targets share a point.
 */
function keptLanternIndices(state: GardenState, active: readonly string[]): Set<number> {
  const stage = state.stage;
  const points = state.placed?.points ?? [];
  if (stage === null || stage.kind !== 'lantern') return new Set();
  const priority = (index: number): number => (active.includes(targetIdOf(index)) ? 0 : index < stage.rule.next ? 1 : 2);
  const order = points.map((_, index) => index).sort((a, b) => priority(a) - priority(b) || a - b);
  const seen = new Set<WorldPoint>();
  const kept = new Set<number>();
  for (const index of order) {
    const point = points[index];
    if (point === undefined || seen.has(point)) continue;
    seen.add(point);
    kept.add(index);
  }
  return kept;
}

/** The ids of the targets that can be selected now (Req 2.7, 5.3, 8.1). Nothing is selectable before travel stops. */
function activeIdsOf(state: GardenState): string[] {
  const stage = state.stage;
  if (stage === null || !targetsActive(state.session)) return [];
  if (stage.kind === 'lantern') {
    const ids = activeLanternIds(stage.rule);
    // A gated lantern is not active: the hand is on the point it reuses (commit A).
    return state.lanternGate ? ids.filter((id) => id !== targetIdOf(stage.rule.next)) : ids;
  }
  if (stage.kind === 'whisper') {
    if (stage.rule.path.phase === 'open') return pathTargetsOf(stage.targets).map((target) => target.id);
    const presented = presentedTargetId(stage.rule);
    return presented === null ? [] : [presented];
  }
  if (stage.kind === 'hall') {
    // The echo objects and the replay target take selections only on the player's turn, and not while a held pointer
    // has not left them (hall-level Req 4.5, 4.6).
    const recall = stage.rule.recall;
    if (recall === null || recall.phase !== 'yourTurn') return [];
    return [...stage.rule.items, REPLAY_TARGET_ID].filter((id) => !state.hallGate.includes(id));
  }
  if (stage.kind === 'bloom') {
    // The controls of the mode, but not one whose place still holds the hand that selected the last control.
    return activeControls(stage.rule).filter((control) => !state.bloomGate.includes(roleOf(control))).map(bloomTargetId);
  }
  // The door target has one target, selected once.
  return stage.rule.done ? [] : [stage.rule.targetId];
}

/**
 * The point of an active target and its index in the placement, or null when the target is not placed. A lantern is
 * found by its index; a whisper target is found by the identity of its point (Req 10, 22.4).
 */
function placedTargetOf(state: GardenState, id: string): { point: WorldPoint; index: number } | null {
  const stage = state.stage;
  const placed = state.placed;
  if (stage === null || placed === null) return null;
  if (stage.kind === 'lantern') {
    const index = Number(id.slice('lantern-'.length));
    const point = placed.points[index];
    return point === undefined ? null : { point, index };
  }
  if (stage.kind === 'hall-door') {
    const point = placed.points[0];
    return id === stage.rule.targetId && point !== undefined ? { point, index: 0 } : null;
  }
  if (stage.kind === 'bloom') {
    const control = controlOf(id);
    if (control === null) return null;
    const point = stage.controls[roleOf(control)];
    const index = placed.points.indexOf(point);
    return index < 0 ? null : { point, index };
  }
  if (stage.kind === 'hall') {
    const echo = stage.rule.items.indexOf(id);
    const point = echo >= 0 ? stage.roles.echoes[echo] : id === REPLAY_TARGET_ID ? stage.roles.replay : undefined;
    if (point === undefined) return null;
    const index = placed.points.indexOf(point);
    return index < 0 ? null : { point, index };
  }
  const target = stage.targets.find((candidate) => candidate.id === id);
  if (target === undefined) return null;
  const index = placed.points.indexOf(target.point);
  return index < 0 ? null : { point: target.point, index };
}

/**
 * The hit circles of the active targets (design 3 steps 6 and 7). Each circle comes from targetScreen, the function
 * that the drawing uses too, so the hit area and the drawn target cannot differ (steering 10, item 3).
 */
export function activeHitAreas(state: GardenState, frame: ProjectionFrame, head: Vec2 = CENTRE_HEAD): HitArea[] {
  if (state.stage === null || state.placed === null) return [];
  const view = viewOf(state.session, head);
  const areas: HitArea[] = [];
  for (const id of activeIdsOf(state)) {
    const found = placedTargetOf(state, id);
    if (found === null) continue;
    const screen = targetScreen(found.point, state.placed.snapshot.radius, view, frame, WORLD_TUNING);
    if (screen === null) continue;
    areas.push({ targetId: id, activationId: activationOf(state.stage, id), centre: screen.position, radius: screen.radius });
  }
  return areas;
}

/**
 * The activation id of a target (Req 17.13): a new id is a new period in which the target can be selected, and a target
 * is selected once per period. A spirit of Whisper Glade appears once per presentation, and again after each mistake.
 * Its id therefore counts the completed presentations and the mistakes of the current one. Both stay the same for every
 * frame of one appearance. The path options and the lanterns keep the id of their round.
 */
function activationOf(stage: ActiveStage, id: string): string {
  const base = `${id}@${stage.round}`;
  // Each entry of each attempt of the Echo challenge is a new period, so a selection counts once per entry: an item that was
  // entered can be selected again, and that is a mistake (hall-level Req 4.8), once the hand has left it (marrow Req 17.12).
  if (stage.kind === 'hall') return `${base}:${stage.rule.round}:${stage.rule.recall?.attempt ?? 0}:${stage.rule.recall?.entered ?? 0}`;
  // A Bloom control is a new period after every change of mode or of the garden, so Draw after Stop, a second Undo and a
  // second save can each be selected (bloom-garden Req 2.2, 5.4, 6.7).
  if (stage.kind === 'bloom') return `${base}:${stage.rule.epoch}`;
  if (stage.kind !== 'whisper' || stage.rule.path.phase !== 'waiting') return base;
  return `${base}:${stage.rule.attention.completed}:${stage.rule.attention.mistakes}`;
}

/** Sends a stage completion to the session. The session refuses it under a flag or in another phase, and then nothing changes (Req 1.3). */
function complete(
  state: GardenState,
  stage: StageId,
  input: { dtMs: number; motion: MotionLevel; suspension: Suspension },
  effects: GardenEffect[],
): GardenState {
  const step = stepSession(state.session, { kind: 'stageCompleted', stage }, input);
  for (const effect of step.effects) effects.push({ kind: 'session', effect });
  return { ...state, session: step.state };
}

/**
 * The attention events of one step, in order (design 3 step 8): each event is an effect, and its help events run
 * through the policy right after it. The demonstration flag follows the events (Req 5.3).
 */
function attentionStep(state: GardenState, events: readonly AttentionEvent[], effects: GardenEffect[]): GardenState {
  let next = state;
  for (const event of events) {
    effects.push({ kind: 'attention', event });
    next = { ...next, playback: playbackAfter(event, next.playback) };
    next = helpStep(next, helpEventsOf(event, flagsOf(next)), effects);
  }
  return next;
}

/**
 * One frame of a garden session (design 3 steps 5 to 8). The session takes the event and the time first. A stage that
 * activates is placed. The dwell reads the pointers over the active targets. The stage rule takes the selections, and
 * none of them while a pause or a tracking hold is on (Req 1.4). A completion goes to the session, which decides the
 * transition (Req 1.3).
 */
export function stepGarden(env: GardenEnv, state: GardenState, frame: GardenFrame): GardenStep {
  const effects: GardenEffect[] = [];
  const suspended = frame.suspension.paused || frame.suspension.holdActive;
  const sessionInput = { dtMs: frame.sessionDt, motion: frame.motion, suspension: frame.suspension };

  // Steps 2 and 9: the session takes the event and the time.
  const first = stepSession(state.session, frame.event, sessionInput);
  let next: GardenState = { ...state, session: first.state };
  for (const effect of first.effects) effects.push({ kind: 'session', effect });

  // Step 5: a stage that activated gets its rule, and its round is placed. The door stop places the door target.
  for (const effect of first.effects) {
    if (effect.kind === 'stageActivated') next = activate(env, next, effect.stage, frame, effects);
    if (effect.kind === 'doorReached') next = placeDoor(env, next, effects);
  }

  // Steps 6 and 7: the dwell over the active targets. The interaction layer uses the head offset of this frame, which the
  // view lock holds while a dwell is in progress (steering 8). The hit areas and the dwell use the same offset.
  const live = frame.head ?? CENTRE_HEAD;
  const interaction = interactionHeadOf(state.view, live);
  // The gate latches: once set on lighting a lantern, it stays on while the hand is still inside the shared circle, and it
  // clears when the hand has left. Then the next lantern activates and stays active (commit A).
  next = { ...next, lanternGate: next.lanternGate && lanternGateOf(next, frame.pointers, env.reach.frame, interaction) };
  // The hall gate latches the same way: a target stays gated while its pointer is still inside it (hall-level Req 4.6).
  if (next.hallGate.length > 0) {
    const inside = hallInsideIds(next, frame.pointers, env.reach.frame, interaction);
    next = { ...next, hallGate: next.hallGate.filter((id) => inside.includes(id)) };
  }
  // The Bloom places latch the same way: a place waits while the hand that selected its last control is still inside it.
  if (next.bloomGate.length > 0 && next.stage !== null && next.stage.kind === 'bloom') {
    const inside = bloomInsideRoles(next, next.stage, frame.pointers, env.reach.frame, interaction);
    next = { ...next, bloomGate: next.bloomGate.filter((role) => inside.includes(role)) };
  }
  const dwell = stepDwell(next.dwell, { dt: frame.presenceDt, pointers: frame.pointers, hitAreas: activeHitAreas(next, env.reach.frame, interaction) });
  const activeIds = activeIdsOf(next);
  const dwellActive = activeIds.some((id) => dwellView(dwell.state, id).owner !== null);
  next = {
    ...next,
    dwell: dwell.state,
    dwellActive,
    view: stepView(state.view, live, interaction, dwellActive, frame.presenceDt),
  };
  const selections = suspended ? [] : dwell.events.map((event) => event.targetId);

  // Step 8: the stage rule, while targets are active.
  const stage = next.stage;
  if (stage === null || !targetsActive(next.session)) return { state: next, effects };
  if (stage.kind === 'lantern') {
    const helpRequested = !suspended && frame.helpRequested === true;
    const step = stepLanternGlade(stage.rule, selections, frame.sessionDt, helpRequested);
    next = { ...next, stage: { ...stage, rule: step.state } };
    if (step.patch !== null && step.note !== null) {
      effects.push({ kind: 'lanternLit', index: step.patch, note: step.note });
      next = helpStep(next, [{ kind: 'stepCompleted', ...flagsOf(next) }], effects);
      // A lantern that reuses the point of the one just lit waits while the hand stays on that point (commit A).
      next = { ...next, lanternGate: lanternGateOf(next, frame.pointers, env.reach.frame, interaction) };
    }
    if (step.completed) {
      next = helpStep(next, [{ kind: 'roundEnded', motorStepAllowed: MOTOR_STEP_ALLOWED, ...flagsOf(next) }], effects);
      next = complete(next, stage.id, sessionInput, effects);
    }
    return { state: next, effects };
  }
  if (stage.kind === 'whisper') {
    // No time and no help request reach the round while a flag is set (Req 1.4).
    const dt = suspended ? 0 : frame.sessionDt;
    const helpRequested = !suspended && frame.helpRequested === true;
    const step = stepWhisperGlade(stage.rule, selections, dt, helpRequested);
    next = { ...next, stage: { ...stage, rule: step.state } };
    next = attentionStep(next, step.events, effects);
    if (stage.rule.path.phase === 'waiting' && step.state.path.phase === 'open') next = placePath(env, next, effects);
    // A new appearance of a spirit (the next presentation, or the same one after a mistake) moves the spirits to new random spots.
    const appeared =
      step.state.path.phase === 'waiting' &&
      (step.state.attention.completed !== stage.rule.attention.completed || step.state.attention.mistakes !== stage.rule.attention.mistakes);
    if (appeared && next.stage !== null && next.stage.kind === 'whisper') {
      const spirits = placeSpirits(env, next, next.stage.targets, next.placed?.snapshot);
      if (spirits !== null) next = { ...next, stage: { ...next.stage, targets: spirits.targets }, placed: spirits.placed, rng: spirits.rng };
    }
    if (step.completed && step.state.path.dressing !== null) {
      effects.push({ kind: 'pathChosen', option: step.state.path.dressing });
      next = complete(next, stage.id, sessionInput, effects);
    }
    return { state: next, effects };
  }
  if (stage.kind === 'hall-door') {
    const step = stepDoor(stage.rule, selections);
    next = { ...next, stage: { ...stage, rule: step.state } };
    // The arch done, the house and its door stand at the arch, and the handle is a new placement (owner, 2026-12-04).
    if (step.archDone) next = placeDoor(env, next, effects, step.state);
    // The door opens the way into the hall. It does not complete the stage (hall-level Req 1.5).
    if (step.opened) next = openDoor(next, sessionInput, effects);
    return { state: next, effects };
  }
  if (stage.kind === 'hall') {
    // No time and no help request reach the Echo challenge while a flag is set (Req 1.4).
    const dt = suspended ? 0 : frame.sessionDt;
    const helpRequested = !suspended && frame.helpRequested === true;
    const step = stepHall(stage.rule, { selected: selections, help: helpRequested }, dt);
    next = { ...next, stage: { ...stage, rule: step.state } };
    next = hallStep(next, step.events, effects);
    // The player's turn latches the targets that already hold a pointer, so a held hand does not select (Req 4.6).
    if (step.events.some((event) => event.kind === 'yourTurn')) {
      next = { ...next, hallGate: hallInsideIds(next, frame.pointers, env.reach.frame, interaction) };
    }
    if (step.completed) next = complete(next, stage.id, sessionInput, effects);
    return { state: next, effects };
  }
  return bloomFrame(env, next, stage, dwell.events, frame, { live, interaction, dwellActive }, sessionInput, effects);
}

/** The places of the Bloom controls that hold a valid pointer, at the head view of the frame. */
function bloomInsideRoles(state: GardenState, stage: BloomStage, pointers: readonly PointerInput[], frame: ProjectionFrame, head: Vec2): BloomRole[] {
  const placed = state.placed;
  if (placed === null) return [];
  const view = viewOf(state.session, head);
  return BLOOM_ROLES.filter((role) => {
    const screen = targetScreen(stage.controls[role], placed.snapshot.radius, view, frame, WORLD_TUNING);
    if (screen === null) return false;
    return pointers.some(
      (pointer) => pointer.valid && Math.hypot(pointer.pos.x - screen.position.x, pointer.pos.y - screen.position.y) <= screen.radius,
    );
  });
}

type BloomStage = Extract<ActiveStage, { kind: 'bloom' }>;

/** Each valid wrist's point in garden coordinates, through the one screenToWorld on the Bloom layer (design section 7.3). */
function gardenPointsOf(stage: BloomStage, session: SessionState, pointers: readonly PointerInput[], frame: ProjectionFrame, head: Vec2) {
  const view = viewOf(session, head);
  const out: { left?: GardenPoint | null; right?: GardenPoint | null } = {};
  for (const pointer of pointers) {
    if (!pointer.valid) {
      out[pointer.wrist] = null;
      continue;
    }
    const world = screenToWorld(pointer.pos, view, stage.area.layer, frame);
    const point = world === null ? null : gardenPointOf(stage.area, world);
    out[pointer.wrist] = point !== null && insideGarden(point) ? point : null;
  }
  return out;
}

/**
 * One frame of Bloom (bloom-garden design section 7.2). The dwell's selections keep their wrist; keys act at once. The
 * selected places wait for the hand to leave. Only the drawing wrist's point reaches the rule. The view lock also holds
 * while a stroke is open. "Save my garden" only emits saveRequested: the UI saves, and sends gardenSaved after a read-back
 * (design section 8.4).
 */
function bloomFrame(
  env: GardenEnv,
  state: GardenState,
  stage: BloomStage,
  dwellEvents: readonly { readonly targetId: string; readonly wrist: PointerInput['wrist'] }[],
  frame: GardenFrame,
  head: { readonly live: Vec2; readonly interaction: Vec2; readonly dwellActive: boolean },
  sessionInput: { dtMs: number; motion: MotionLevel; suspension: Suspension },
  effects: GardenEffect[],
): GardenStep {
  const suspended = frame.suspension.paused || frame.suspension.holdActive;
  const selected: BloomSelection[] = [];
  if (!suspended) {
    for (const event of dwellEvents) {
      const control = controlOf(event.targetId);
      if (control !== null) selected.push({ control, wrist: event.wrist });
    }
    for (const control of frame.keyControls ?? []) selected.push({ control, wrist: null });
  }
  const points = gardenPointsOf(stage, state.session, frame.pointers, env.reach.frame, head.interaction);
  const step = stepBloom(stage.rule, {
    selected,
    drawing: drawingPointOf(stage.rule, points),
    keyLine: frame.keyLine === true,
    suspended,
    dtMs: frame.sessionDt,
  });
  let next: GardenState = { ...state, stage: { ...stage, rule: step.state } };
  for (const event of step.events) effects.push({ kind: 'bloom', event });
  if (selected.length > 0) next = { ...next, bloomGate: bloomInsideRoles(next, stage, frame.pointers, env.reach.frame, head.interaction) };
  // The view lock holds from the frame a stroke opens (Req 3.5): the view is stepped again with the stroke counted.
  next = { ...next, view: stepView(state.view, head.live, head.interaction, head.dwellActive || strokeOpen(step.state), frame.presenceDt) };
  return { state: next, effects };
}

/** The line the player reads now: the stage's copy key, or null when no line is due (Req 14, 15.1). */
export function instructionKeyOf(state: GardenState): string | null {
  const stage = state.stage;
  if (stage === null) return null;
  if (stage.kind === 'hall-door') return stage.copy;
  if (stage.kind === 'bloom') {
    const full = stage.rule.garden.strokes.length >= BLOOM_TUNING.maxStrokes;
    if (stage.rule.mode === 'confirmReset') return stage.copy.confirm;
    if (stage.rule.mode === 'drawing') return stage.copy.drawing;
    return full ? stage.copy.full : stage.copy.idle;
  }
  if (stage.kind === 'hall') return hallLineKey(stage.rule);
  if (stage.kind === 'whisper') return whisperLineKey(stage.rule);
  return lanternLineKey(stage.rule);
}

/** One target as it is drawn: its id, its index in the placement, whether it is lit or active, and its screen circle (null when culled). */
export interface DrawnTarget {
  readonly id: string;
  /** The target's shape: a lantern, a whisper shape (a blue drop, a gold leaf, or a path option), or a hall shape. */
  readonly shape: 'lantern' | WhisperShape | HallShape | BloomShape;
  readonly index: number;
  readonly lit: boolean;
  readonly active: boolean;
  readonly centre: Vec2 | null;
  readonly radius: number;
}

/**
 * The targets of the round in progress, as they are drawn. Each circle is the one the hit test uses (targetScreen), so a
 * player sees the target where it can be selected (steering 10, item 3). A lantern round draws every lantern; a whisper
 * round draws only the targets that can be selected now, so one spirit is shown at a time (Req 5.3).
 */
export function drawnTargetsOf(state: GardenState, frame: ProjectionFrame, head: Vec2 = CENTRE_HEAD): DrawnTarget[] {
  const stage = state.stage;
  if (stage === null || state.placed === null) return [];
  const view = viewOf(state.session, head);
  const radius = state.placed.snapshot.radius;
  if (stage.kind === 'lantern') {
    const active = activeIdsOf(state);
    const keep = keptLanternIndices(state, active);
    return state.placed.points.map((point, index): DrawnTarget => {
      const id = targetIdOf(index);
      const screen = targetScreen(point, radius, view, frame, WORLD_TUNING);
      return {
        id,
        shape: 'lantern',
        index,
        lit: index < stage.rule.next,
        active: active.includes(id),
        centre: screen?.position ?? null,
        radius: screen?.radius ?? 0,
      };
    }).filter((target) => keep.has(target.index));
  }
  if (stage.kind === 'hall') {
    // The echo objects and the replay target are all drawn all the time. Only the player's turn makes them active.
    const active = activeIdsOf(state);
    const cue = hallCueOf(stage.rule);
    // On the player's turn the items entered so far stay lit, so the progress of the repetition shows on the objects.
    const recall = stage.rule.recall;
    const entered = recall !== null && recall.phase === 'yourTurn' ? recall.sequence.slice(0, recall.entered) : [];
    const ids = [...stage.rule.items, REPLAY_TARGET_ID];
    return ids.flatMap((id): DrawnTarget[] => {
      const found = placedTargetOf(state, id);
      if (found === null) return [];
      const screen = targetScreen(found.point, radius, view, frame, WORLD_TUNING);
      const echo = stage.rule.items.indexOf(id);
      return [
        {
          id,
          shape: echo >= 0 ? 'echo' : 'replay',
          index: echo >= 0 ? echo : stage.rule.items.length,
          // The item whose cue is on in the playback is lit: its light shows with its note (Req 9.4). So are the items entered.
          lit: cue === id || entered.includes(id),
          active: active.includes(id),
          centre: screen?.position ?? null,
          radius: screen?.radius ?? 0,
        },
      ];
    });
  }
  if (stage.kind === 'bloom') {
    // The controls that can be selected now, each in its place (bloom-garden design section 8.3).
    const active = activeIdsOf(state);
    return activeControls(stage.rule).flatMap((control): DrawnTarget[] => {
      const id = bloomTargetId(control);
      const found = placedTargetOf(state, id);
      if (found === null) return [];
      const screen = targetScreen(found.point, radius, view, frame, WORLD_TUNING);
      return [
        {
          id,
          shape: control,
          index: BLOOM_ROLES.indexOf(roleOf(control)),
          lit: false,
          active: active.includes(id),
          centre: screen?.position ?? null,
          radius: screen?.radius ?? 0,
        },
      ];
    });
  }
  if (stage.kind === 'hall-door') {
    // The door target is a transparent marker, like a lantern (hall-level Req 1.1).
    const point = state.placed.points[0];
    if (point === undefined) return [];
    const screen = targetScreen(point, radius, view, frame, WORLD_TUNING);
    return [
      {
        id: stage.rule.targetId,
        shape: 'lantern',
        index: 0,
        lit: false,
        active: activeIdsOf(state).includes(stage.rule.targetId),
        centre: screen?.position ?? null,
        radius: screen?.radius ?? 0,
      },
    ];
  }
  if (stage.kind !== 'whisper') return [];
  const active = activeIdsOf(state);
  return active.flatMap((id) => {
    const found = placedTargetOf(state, id);
    const target = stage.targets.find((candidate) => candidate.id === id);
    if (found === null || target === undefined) return [];
    const screen = targetScreen(found.point, radius, view, frame, WORLD_TUNING);
    return [
      {
        id,
        shape: target.shape,
        index: found.index,
        lit: false,
        active: true,
        centre: screen?.position ?? null,
        radius: screen?.radius ?? 0,
      },
    ];
  });
}
