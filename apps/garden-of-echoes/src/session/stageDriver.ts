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
import { ATTENTION_TUNING, seedRng, type AttentionEvent, type Rng } from 'marrow/challenges';
import { targetScreen, TUNING as WORLD_TUNING, type LayerRef, type ProjectionFrame, type View, type WorldPoint } from 'world-view';
import { INTERACTION_LAYER } from '../scene/forestLayers';
import { LANTERN_COUNT, type LanternGladeContent } from '../stages/lantern-glade/content';
import { activeLanternIds, createLanternGlade, lineKey as lanternLineKey, stepLanternGlade, targetIdOf, type LanternState } from '../stages/lantern-glade/rules';
import { placeRound, type PlaceRoundInput, type PlacedRound } from '../stages/shared/placeRound';
import type { PlaceholderContent, SlotSpec } from '../stages/shared/placeholderContent';
import { createPlaceholder, stepPlaceholder, type PlaceholderState } from '../stages/shared/placeholderRule';
import type { WhisperGladeContent } from '../stages/whisper-glade/content';
import { PATH_TARGET_IDS, type PathOption } from '../stages/whisper-glade/pathChoice';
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
/** The seed of a session when the caller gives none. Tests and the simulator pass their own (Req 19). */
export const DEFAULT_SEED = 42;

/** The stages that are placeholders in this spec: each has one target and its own content (design 4.1). */
export type PlaceholderStageId = 'whisper-hall' | 'bloom';

/** The shape that marks a whisper target: a blue drop or a gold leaf (Req 5.6), or one of the two path options (Req 8.1). */
export type WhisperShape = 'drop' | 'leaf' | PathOption;

/** One target of Whisper Glade: its id, its point on the interaction layer (the same object placeRound returns) and its shape. */
export interface WhisperTarget {
  readonly id: string;
  readonly point: WorldPoint;
  readonly shape: WhisperShape;
}

export interface GardenContent {
  readonly lantern: LanternGladeContent;
  readonly whisper: WhisperGladeContent;
  readonly placeholders: Readonly<Record<PlaceholderStageId, PlaceholderContent>>;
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
  | { readonly kind: 'placeholder'; readonly id: PlaceholderStageId; readonly rule: PlaceholderState; readonly copy: string; readonly round: number };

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
}

export type GardenEffect =
  | { readonly kind: 'session'; readonly effect: SessionEffect }
  | { readonly kind: 'lanternLit'; readonly index: number; readonly note: string }
  | { readonly kind: 'attention'; readonly event: AttentionEvent }
  | { readonly kind: 'pathChosen'; readonly option: PathOption }
  | { readonly kind: 'help'; readonly output: HelpOutput }
  | { readonly kind: 'noSlot' };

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
  });
}

/** The targets of Whisper Glade: the two spirits at their slots, then the two path options at theirs. */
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
    const spirits = spiritTargetsOf(targets).map((target) => target.point);
    const placed = placeOn(env, state, spirits, spirits.length);
    // Two spirit positions need two distinct points (Req 5.1, garden-level 10.6 as approved): otherwise no usable slot.
    if (placed.kind !== 'simultaneous') {
      effects.push({ kind: 'noSlot' });
      return { ...state, stage: null, placed: null, rounds: round, rng: started.rng };
    }
    return {
      ...state,
      stage: { kind: 'whisper', id, rule: started.state, targets, round },
      placed,
      rounds: round,
      rng: started.rng,
    };
  }
  // A placeholder stage has one target, placed through placeRound like a lantern round (Req 9.1, 9.2).
  const content = env.content.placeholders[id];
  // The content has one slot per placeholder stage (validatePlaceholder needs at least one); the first one is the target.
  const slot = content.target.slots[0];
  if (slot === undefined) throw new Error(`${id}: the placeholder content has no slot`);
  const placed = placeOn(env, state, [placeholderPointOf(slot)], 1, placeholderLayerOf(slot));
  if (placed.kind === 'none') {
    effects.push({ kind: 'noSlot' });
    return { ...state, stage: null, placed: null, rounds: round };
  }
  return {
    ...state,
    stage: { kind: 'placeholder', id, rule: createPlaceholder(content), copy: content.target.copy, round },
    placed,
    rounds: round,
  };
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
  if (stage.kind === 'placeholder') {
    const point = placed.points[0];
    return id === stage.rule.targetId && point !== undefined ? { point, index: 0 } : null;
  }
  if (stage.kind !== 'whisper') return null;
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

  // The door stop has no target yet (hall-level task 2): the door opens as soon as the session is not suspended. Task 3
  // replaces this with the door target of the hall.
  if (next.session.phase === 'AT_DOOR' && !suspended) {
    const opened = stepSession(next.session, { kind: 'doorOpened' }, sessionInput);
    next = { ...next, session: opened.state };
    for (const effect of opened.effects) effects.push({ kind: 'session', effect });
  }

  // Step 5: a stage that activated gets its rule, and its round is placed.
  for (const effect of first.effects) {
    if (effect.kind === 'stageActivated') next = activate(env, next, effect.stage, frame, effects);
  }

  // Steps 6 and 7: the dwell over the active targets. The interaction layer uses the head offset of this frame, which the
  // view lock holds while a dwell is in progress (steering 8). The hit areas and the dwell use the same offset.
  const live = frame.head ?? CENTRE_HEAD;
  const interaction = interactionHeadOf(state.view, live);
  // The gate latches: once set on lighting a lantern, it stays on while the hand is still inside the shared circle, and it
  // clears when the hand has left. Then the next lantern activates and stays active (commit A).
  next = { ...next, lanternGate: next.lanternGate && lanternGateOf(next, frame.pointers, env.reach.frame, interaction) };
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
    const step = stepLanternGlade(stage.rule, selections, frame.sessionDt);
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
    if (step.completed && step.state.path.dressing !== null) {
      effects.push({ kind: 'pathChosen', option: step.state.path.dressing });
      next = complete(next, stage.id, sessionInput, effects);
    }
    return { state: next, effects };
  }
  const step = stepPlaceholder(stage.rule, selections);
  next = { ...next, stage: { ...stage, rule: step.state } };
  if (step.completed && !stage.rule.done) next = complete(next, stage.id, sessionInput, effects);
  return { state: next, effects };
}

/** The line the player reads now: the stage's copy key, or null when no line is due (Req 14, 15.1). */
export function instructionKeyOf(state: GardenState): string | null {
  const stage = state.stage;
  if (stage === null) return null;
  if (stage.kind === 'placeholder') return stage.copy;
  if (stage.kind === 'whisper') return whisperLineKey(stage.rule);
  return lanternLineKey(stage.rule);
}

/** One target as it is drawn: its id, its index in the placement, whether it is lit or active, and its screen circle (null when culled). */
export interface DrawnTarget {
  readonly id: string;
  /** The target's shape: a lantern, or a whisper shape (a blue drop, a gold leaf, or a path option). */
  readonly shape: 'lantern' | WhisperShape;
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
  if (stage.kind === 'placeholder') {
    // The one target of a placeholder stage is a transparent marker, like a lantern (Req 9.1, 9.2).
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
