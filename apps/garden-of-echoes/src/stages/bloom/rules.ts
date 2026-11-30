// The Bloom rule (bloom-garden design section 6; requirements 2, 3, 4.5 to 4.7, 5, 7.6, 10.2). Pure: it takes this
// frame's control selections, the drawing wrist's garden point and the session delta, and gives the next state and its
// events. It does no I/O: "Save my garden" only emits saveRequested, and the UI saves (design section 8.4).
//
// Decisions of 2026-11-30: a dwell on Draw starts drawing mode and makes the selecting wrist the drawing wrist; a stroke is
// open while that wrist is inside the area; colours follow COLOUR_CYCLE; the garden stays open after saving.
import { nextUnit, seedRng, type Rng } from 'marrow/challenges';
import type { WristId } from 'marrow/core';
import { colourAt, EMPTY_GARDEN, type Garden, type GardenPoint, type Stroke } from './garden';
import { IDLE_RECORDER, stepRecorder, type Recorder } from './recorder';
import { simplifyStroke } from './simplify';
import { BLOOM_TUNING, type BloomTuning } from './tuning';

export type ControlId = 'draw' | 'stop' | 'undo' | 'reset' | 'save' | 'resetKeep' | 'resetClear';
export type BloomMode = 'idle' | 'drawing' | 'confirmReset';

export interface BloomState {
  /** The strokes, loaded or drawn in this session. */
  readonly garden: Garden;
  /** Per stroke: the stage time its stroke closed, or null for a loaded stroke, which shows fully grown (Req 4.7). */
  readonly bornAtMs: readonly (number | null)[];
  /** Stage time on the session clock. It stops while a suspension flag is set (Req 7.6). */
  readonly clockMs: number;
  readonly mode: BloomMode;
  /** The mode a reset confirmation returns to with "Keep it". */
  readonly before: 'idle' | 'drawing';
  readonly drawingWrist: WristId | null;
  readonly recorder: Recorder;
  /** The stroke seeds (Req 4.5). */
  readonly rng: Rng;
  /**
   * Counts the changes of mode and of the garden. The driver puts it in the activation id of every control, so after Draw,
   * Stop, Undo or a save each control can be selected again (marrow Req 17.13: one selection per activation).
   */
  readonly epoch: number;
}

/** One control chosen this frame: by a dwell, which names its wrist, or by a key, which names none. */
export interface BloomSelection {
  readonly control: ControlId;
  readonly wrist: WristId | null;
}

export interface BloomInput {
  readonly selected: readonly BloomSelection[];
  /** The drawing wrist's point in garden coordinates this frame, or null (design section 7.3). */
  readonly drawing: GardenPoint | null;
  /** The keyboard's "Draw a line" was pressed this frame (Req 10.2, design section 8.3). */
  readonly keyLine?: boolean;
  readonly suspended: boolean;
  /** The session delta, in ms. */
  readonly dtMs: number;
}

export type BloomEvent =
  | { readonly kind: 'drawingStarted'; readonly wrist: WristId }
  | { readonly kind: 'drawingEnded' }
  | { readonly kind: 'plantGrown'; readonly index: number }
  | { readonly kind: 'strokeDropped' }
  | { readonly kind: 'undone' }
  | { readonly kind: 'resetAsked' }
  | { readonly kind: 'resetKept' }
  | { readonly kind: 'gardenCleared' }
  | { readonly kind: 'saveRequested' }
  | { readonly kind: 'full' };

export interface BloomStep {
  readonly state: BloomState;
  readonly events: readonly BloomEvent[];
}

type Tuning = Pick<BloomTuning, 'maxStrokes' | 'maxPoints' | 'maxRawPoints' | 'minPointDistance' | 'simplifyEpsilon'>;

const SEED_RANGE = 2 ** 32;
/** The keyboard line: a gentle arc of this many points between two seeded points, kept away from the area's edges. */
const LINE_POINTS = 16;
const LINE_INSET = 0.15;
const LINE_BOW = 0.15;

/** The Bloom stage at its start, with the loaded garden (empty when there is none) and the stage's seed. */
export function createBloom(garden: Garden = EMPTY_GARDEN, seed: number = 0): BloomState {
  return {
    garden,
    bornAtMs: garden.strokes.map(() => null),
    clockMs: 0,
    mode: 'idle',
    before: 'idle',
    drawingWrist: null,
    recorder: IDLE_RECORDER,
    rng: seedRng(seed),
    epoch: 0,
  };
}

const isFull = (state: BloomState, tuning: Tuning): boolean => state.garden.strokes.length >= tuning.maxStrokes;

/** The controls that can be selected now (design section 6). */
export function activeControls(state: BloomState, tuning: Tuning = BLOOM_TUNING): ControlId[] {
  const some = state.garden.strokes.length > 0;
  switch (state.mode) {
    case 'confirmReset':
      return ['resetKeep', 'resetClear'];
    case 'drawing':
      return ['stop', ...(some ? (['undo', 'reset'] as const) : []), 'save'];
    case 'idle':
      return [...(isFull(state, tuning) ? [] : (['draw'] as const)), ...(some ? (['undo', 'reset'] as const) : []), 'save'];
  }
}

/** Adds a closed stroke as a plant, or drops it when it simplifies to one point or the garden is full. */
function addStroke(state: BloomState, raw: readonly GardenPoint[], tuning: Tuning, events: BloomEvent[]): BloomState {
  const points = simplifyStroke(raw, tuning);
  if (points === null || isFull(state, tuning)) {
    events.push({ kind: 'strokeDropped' });
    return state;
  }
  const draw = nextUnit(state.rng);
  const stroke: Stroke = { points, seed: Math.floor(draw.value * SEED_RANGE), colour: colourAt(state.garden.strokes.length) };
  events.push({ kind: 'plantGrown', index: state.garden.strokes.length });
  return {
    ...state,
    rng: draw.rng,
    garden: { strokes: [...state.garden.strokes, stroke] },
    bornAtMs: [...state.bornAtMs, state.clockMs],
  };
}

/** Closes the open stroke, if any, and keeps it as a plant. */
function closeStroke(state: BloomState, tuning: Tuning, events: BloomEvent[]): BloomState {
  const step = stepRecorder(state.recorder, { inside: null, close: true }, tuning);
  const closed = { ...state, recorder: step.rec };
  return step.closed === null ? closed : addStroke(closed, step.closed, tuning, events);
}

/** The keyboard line (Req 10.2): an arc between two seeded points, as if drawn by hand. */
function keyboardLine(state: BloomState): { points: GardenPoint[]; rng: Rng } {
  let rng = state.rng;
  const unit = (): number => {
    const draw = nextUnit(rng);
    rng = draw.rng;
    return draw.value;
  };
  const span = 1 - 2 * LINE_INSET;
  const a: GardenPoint = [LINE_INSET + unit() * span, LINE_INSET + unit() * span];
  const b: GardenPoint = [LINE_INSET + unit() * span, LINE_INSET + unit() * span];
  const bow = (unit() * 2 - 1) * LINE_BOW;
  const mid: GardenPoint = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bow, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bow];
  const points: GardenPoint[] = [];
  for (let i = 0; i < LINE_POINTS; i++) {
    const t = i / (LINE_POINTS - 1);
    const u = 1 - t;
    points.push([u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0], u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1]]);
  }
  return { points, rng };
}

function select(state: BloomState, selection: BloomSelection, tuning: Tuning, events: BloomEvent[]): BloomState {
  // A control closes the open stroke first (Req 2.4). The closed stroke can make Undo and Reset active.
  const s = closeStroke(state, tuning, events);
  if (!activeControls(s, tuning).includes(selection.control)) return s;
  switch (selection.control) {
    case 'draw':
      if (selection.wrist === null) return s;
      events.push({ kind: 'drawingStarted', wrist: selection.wrist });
      return { ...s, mode: 'drawing', drawingWrist: selection.wrist };
    case 'stop':
      events.push({ kind: 'drawingEnded' });
      return { ...s, mode: 'idle', drawingWrist: null };
    case 'undo': {
      events.push({ kind: 'undone' });
      return { ...s, garden: { strokes: s.garden.strokes.slice(0, -1) }, bornAtMs: s.bornAtMs.slice(0, -1) };
    }
    case 'reset':
      events.push({ kind: 'resetAsked' });
      return { ...s, mode: 'confirmReset', before: s.mode === 'drawing' ? 'drawing' : 'idle' };
    case 'resetKeep':
      events.push({ kind: 'resetKept' });
      return { ...s, mode: s.before, drawingWrist: s.before === 'drawing' ? s.drawingWrist : null };
    case 'resetClear':
      events.push({ kind: 'gardenCleared' });
      return { ...s, mode: 'idle', drawingWrist: null, garden: EMPTY_GARDEN, bornAtMs: [] };
    case 'save':
      events.push({ kind: 'saveRequested' });
      return s;
  }
}

/** One frame of Bloom, in the order of design section 6. */
export function stepBloom(state: BloomState, input: BloomInput, tuning: Tuning = BLOOM_TUNING): BloomStep {
  const events: BloomEvent[] = [];
  let s = state;

  // (1) The controls, in order.
  for (const selection of input.selected) s = select(s, selection, tuning, events);

  // A suspension ends drawing mode and closes the stroke (Req 2.5, 7.6).
  if (input.suspended && s.mode === 'drawing') {
    s = closeStroke(s, tuning, events);
    events.push({ kind: 'drawingEnded' });
    s = { ...s, mode: 'idle', drawingWrist: null };
  }

  // The keyboard line, in drawing mode only (Req 10.2).
  if (input.keyLine === true && !input.suspended && s.mode === 'drawing' && !isFull(s, tuning)) {
    s = closeStroke(s, tuning, events);
    const line = keyboardLine(s);
    s = addStroke({ ...s, rng: line.rng }, line.points, tuning, events);
  }

  // (2) The recorder. Only the drawing wrist's point reaches it, and only in drawing mode (Req 2.3, 3.1, 3.2).
  const drawing = s.mode === 'drawing' && !input.suspended;
  const rec = stepRecorder(s.recorder, { inside: drawing ? input.drawing : null, close: !drawing }, tuning);
  s = { ...s, recorder: rec.rec };
  if (rec.closed !== null) s = addStroke(s, rec.closed, tuning, events);

  // (3) A full garden ends drawing mode (Req 5.1).
  if (isFull(s, tuning) && s.mode === 'drawing') {
    s = closeStroke(s, tuning, events);
    events.push({ kind: 'full' }, { kind: 'drawingEnded' });
    s = { ...s, mode: 'idle', drawingWrist: null };
  }

  // A new epoch for the controls whenever something happened (see BloomState.epoch).
  if (events.length > 0) s = { ...s, epoch: s.epoch + 1 };

  // (4) Stage time, on the session clock (Req 4.7, 7.6).
  if (!input.suspended && Number.isFinite(input.dtMs) && input.dtMs > 0) s = { ...s, clockMs: s.clockMs + input.dtMs };

  return { state: s, events };
}

/**
 * The garden point that reaches the recorder this frame: the drawing wrist's, and never the other wrist's (Req 2.3). The
 * driver gives each wrist's garden point (null when it is invalid or outside the area).
 */
export function drawingPointOf(state: BloomState, points: Partial<Record<WristId, GardenPoint | null>>): GardenPoint | null {
  if (state.mode !== 'drawing' || state.drawingWrist === null) return null;
  return points[state.drawingWrist] ?? null;
}

/** True while a stroke is open, for the view lock (Req 3.5). */
export function strokeOpen(state: BloomState): boolean {
  return state.recorder.open !== null;
}
