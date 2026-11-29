// The input pipeline of one animation frame (garden-level design 10, requirements 3.2, 9, 10, 11, 16.7, 18). Pure: no DOM,
// no React, no clock. It moved here from the playground's frame driver, so the playground and the game run the same steps.
//
// Order within one step:
//   1. presenceDelta from the raw delta and the paused and hidden flags.
//   2. Read the latest frame and check it by reference. A frame is new when it is not the frame last consumed. The timestamp
//      is never read (Req 2.7). A frame seen while paused or hidden is not consumed, so the first frame after resume is new.
//   3. Tracking on this step's validity and presenceDt, then sessionDelta from this step's hold (Req 16.5, 18).
//   4. Head view on this step's landmarks and presenceDt (Req 9). Its offset is output only.
//   5. On a consumed frame: the pointer filter with the presence time since the last consumed frame (Req 8.2), and
//      calibration with frameConsumed. In simulated input the filter is skipped (Req 6.3).
//   6. The one Mapping, rebuilt only when the calibration transform changes, and the screen pointers.
// The dwell (the playground's step 7) and the stage rules are not here. Each caller runs them on the pointers of step 6.
import {
  chooseWholeScreen,
  createCalibration,
  createHeadView,
  createPointerFilter,
  createTracking,
  makeMapping,
  presenceDelta,
  resetPointerFilter,
  retryCalibration,
  sessionDelta,
  skipHeadView,
  stepCalibration,
  stepHeadView,
  stepPointerFilter,
  stepTracking,
  type CalibrationInput,
  type CalibrationMode,
  type CalibrationResult,
  type CalibrationState,
  type Demand,
  type HeadViewInput,
  type HeadViewState,
  type Landmark,
  type Mapping,
  type MappingParams,
  type PointerFilterState,
  type PointerInput,
  type PointerSample,
  type PoseFrame,
  type PoseLandmarks,
  type TrackingEvent,
  type TrackingState,
  type Tuning,
  type Vec2,
  type WristId,
} from 'marrow/core';

/** The pointers of the calibration: camera space, filtered, held between consumed frames. */
type CameraPointers = CalibrationInput['pointers'];

/** The play-area centre is half of each side, in screen units (glossary). */
const HALF = 0.5;
/** Gain 1 is the identity scale of the base mapping (Req 6.3, 11.4). */
const BASE_GAIN = 1;
const NO_LANDMARK: Landmark = { pos: { x: 0, y: 0 }, valid: false };
const NO_LANDMARKS: PoseLandmarks = {
  leftWrist: NO_LANDMARK,
  rightWrist: NO_LANDMARK,
  nose: NO_LANDMARK,
  leftShoulder: NO_LANDMARK,
  rightShoulder: NO_LANDMARK,
};
const ORIGIN: Vec2 = { x: 0, y: 0 };

/** The fixed setup of one run. Nothing here changes while the run lasts. */
export interface InputConfig {
  readonly mode: CalibrationMode;
  /** The wrists the run uses: the player's choice in camera mode, the right wrist in simulated input. */
  readonly activeWrists: readonly WristId[];
  /** A: the play area's width over its height. */
  readonly playAspect: number;
  /** a: the camera frame's aspect, or the play aspect in simulated input. */
  readonly frameAspect: number;
  /** The Placement request of the calibration's end-of-painting check (design section 14.2). */
  readonly demand: Demand;
  readonly tuning: Tuning;
}

/** Everything one step keeps from the one before. */
export interface InputState {
  readonly config: InputConfig;
  readonly calibration: CalibrationState;
  readonly head: HeadViewState;
  readonly tracking: TrackingState;
  readonly filter: PointerFilterState;
  /** The one Mapping of the run, used for every active wrist. */
  readonly mapping: Mapping;
  /** The parameters `mapping` was built from, to tell when a new one is needed. */
  readonly mappingParams: MappingParams;
  /** The filtered camera-space pointers from the last consumed frame. */
  readonly cameraPointers: CameraPointers;
  /** The newest frame that was consumed, by reference. */
  readonly lastFrame: PoseFrame | null;
  /** The driver's clock at the step that first drew `lastFrame`, or null before any frame. */
  readonly frameDrawnAtMs: number | null;
  /** Presence time since the last consumed frame (Req 8.2). */
  readonly sinceConsumedMs: number;
  /** Whether the previous step was paused or hidden. A change to running resets the filter (Req 8.4). */
  readonly frozen: boolean;
}

/** One step's input: the raw delta and flags, the newest frame, and the draw clock. */
export interface InputFrameInput {
  /** The raw delta in milliseconds, from the frame timestamps (clamped by the clocks). */
  readonly rawDtMs: number;
  readonly paused: boolean;
  readonly hidden: boolean;
  /** `source.latest()`, or null before the first frame. */
  readonly frame: PoseFrame | null;
  /** The clock at this step. It is recorded as the draw time of a new frame, never read from `frame.t`. */
  readonly drawAtMs: number;
}

/** What one step returns. */
export interface InputFrameStep {
  readonly state: InputState;
  /** The screen pointers of the active wrists, held between consumed frames. */
  readonly pointers: readonly PointerInput[];
  /** The head offset, in -1..1 on each axis. It never reaches pointers, hit areas, dwell or tracking. */
  readonly headOffset: Vec2;
  readonly presenceDt: number;
  readonly sessionDt: number;
  readonly holdActive: boolean;
  readonly overlayVisible: boolean;
  readonly oneWristHint: boolean;
  readonly trackingEvents: readonly TrackingEvent[];
  /** Whether this step consumed a new frame. */
  readonly newFrame: boolean;
  /** The draw time of `state.lastFrame`, or null before the first frame. */
  readonly frameDrawnAtMs: number | null;
  /** Whether calibration completed in this step. */
  readonly calibrationCompleted: boolean;
}

/** The calibration controls that change the state outside a step. */
export type InputAction = { readonly kind: 'retry' } | { readonly kind: 'wholeScreen' } | { readonly kind: 'skipHeadView' };

function landmarkOf(landmarks: PoseLandmarks, wrist: WristId): Landmark {
  return wrist === 'left' ? landmarks.leftWrist : landmarks.rightWrist;
}

function samplesOf(landmarks: PoseLandmarks, wrists: readonly WristId[]): PointerSample {
  const sample: { [W in WristId]?: Landmark } = {};
  for (const wrist of wrists) sample[wrist] = landmarkOf(landmarks, wrist);
  return sample;
}

/** Simulated input: the pointer's camera position goes through without the filter (Req 6.3). */
function unfilteredPointers(landmarks: PoseLandmarks, wrists: readonly WristId[]): CameraPointers {
  const out: { [W in WristId]?: NonNullable<CameraPointers[W]> } = {};
  for (const wrist of wrists) {
    const landmark = landmarkOf(landmarks, wrist);
    out[wrist] = landmark.valid ? { valid: true, pos: landmark.pos } : { valid: false };
  }
  return out;
}

function toScreenInputs(pointers: CameraPointers, wrists: readonly WristId[], mapping: Mapping): PointerInput[] {
  return wrists.map((wrist): PointerInput => {
    const pointer = pointers[wrist];
    if (pointer !== undefined && pointer.valid) return { wrist, valid: true, pos: mapping.toScreen(pointer.pos) };
    return { wrist, valid: false };
  });
}

/** The transform before calibration completes: gain 1 and the play-area centre (Req 11.11). */
function baseTransform(playAspect: number): CalibrationResult['transform'] {
  return { gain: BASE_GAIN, centre: { x: playAspect * HALF, y: HALF } };
}

function paramsFor(config: InputConfig, transform: CalibrationResult['transform']): MappingParams {
  return {
    playAspect: config.playAspect,
    frameAspect: config.frameAspect,
    gain: transform.gain,
    centre: transform.centre,
  };
}

function sameParams(a: MappingParams, b: MappingParams): boolean {
  return (
    a.playAspect === b.playAspect &&
    a.frameAspect === b.frameAspect &&
    a.gain === b.gain &&
    a.centre.x === b.centre.x &&
    a.centre.y === b.centre.y
  );
}

/** Keeps the current Mapping unless the transform changed, so every wrist shares one object. */
function mappingFor(
  current: { readonly mapping: Mapping; readonly mappingParams: MappingParams },
  config: InputConfig,
  transform: CalibrationResult['transform'],
): { readonly mapping: Mapping; readonly mappingParams: MappingParams } {
  const params = paramsFor(config, transform);
  if (sameParams(params, current.mappingParams)) return current;
  return { mapping: makeMapping(params), mappingParams: params };
}

/** The state before the first frame: painting not started, no frame, no hold, the base mapping. */
export function createInputState(config: InputConfig): InputState {
  const { tuning } = config;
  const params = paramsFor(config, baseTransform(config.playAspect));
  return {
    config,
    calibration: createCalibration({
      activeWrists: config.activeWrists,
      mode: config.mode,
      demand: config.demand,
      frameAspect: config.frameAspect,
      playAspect: config.playAspect,
      tuning,
    }),
    head: createHeadView(),
    tracking: createTracking({ activeWrists: config.activeWrists, mode: config.mode, tuning }),
    filter: createPointerFilter(tuning),
    mapping: makeMapping(params),
    mappingParams: params,
    cameraPointers: {},
    lastFrame: null,
    frameDrawnAtMs: null,
    sinceConsumedMs: 0,
    frozen: false,
  };
}

/** One step of the input pipeline for one animation frame (steps 1 to 6 above). The state and the input are only read. */
export function stepInputFrame(state: InputState, input: InputFrameInput): InputFrameStep {
  const { config } = state;
  const { tuning } = config;
  const simulated = config.mode === 'simulated';
  const frozen = input.paused || input.hidden;
  const resumed = state.frozen && !frozen;
  const presenceDt = presenceDelta(input.rawDtMs, { paused: input.paused, hidden: input.hidden }, tuning);

  // Step 2: the newest frame, checked by reference (Req 2.7).
  const frame = input.frame;
  const landmarks = frame === null ? NO_LANDMARKS : frame.landmarks;
  const newFrame = frame !== null && frame !== state.lastFrame;
  const consumed = newFrame && !frozen;

  // Step 3: tracking on this step's validity, then the session delta from this step's hold.
  const trackingStep = stepTracking(
    state.tracking,
    {
      wristValid: { left: landmarks.leftWrist.valid, right: landmarks.rightWrist.valid },
      noseValid: landmarks.nose.valid,
      calibrating: state.calibration.phase !== 'complete',
    },
    presenceDt,
  );
  const sessionDt = sessionDelta(presenceDt, trackingStep.holdActive);

  // Step 4: head view on this step's landmarks. The simulated pointer is in screen space (Req 6.7).
  const result = state.calibration.result;
  const neutral = result === null ? null : result.head;
  const skip = result !== null && result.head === null;
  const headInput: HeadViewInput = simulated
    ? {
        mode: 'simulated',
        tuning,
        landmarks,
        frameAspect: config.frameAspect,
        neutral,
        skip,
        playAspect: config.playAspect,
        pointer: {
          valid: landmarks.rightWrist.valid,
          pos: landmarks.rightWrist.valid ? state.mapping.toScreen(landmarks.rightWrist.pos) : ORIGIN,
        },
      }
    : { mode: 'camera', tuning, landmarks, frameAspect: config.frameAspect, neutral, skip };
  const head = stepHeadView(state.head, headInput, presenceDt);

  // Step 5: the filter on a consumed frame, with the presence time since the last consumed one.
  let filter = resumed ? resetPointerFilter(state.filter) : state.filter;
  let sinceConsumedMs = resumed ? 0 : state.sinceConsumedMs;
  let cameraPointers = state.cameraPointers;
  let lastFrame = state.lastFrame;
  let frameDrawnAtMs = state.frameDrawnAtMs;
  if (consumed && frame !== null) {
    if (simulated) {
      cameraPointers = unfilteredPointers(frame.landmarks, config.activeWrists);
    } else {
      const filtered = stepPointerFilter(filter, samplesOf(frame.landmarks, config.activeWrists), sinceConsumedMs + presenceDt);
      filter = filtered.state;
      cameraPointers = filtered.pointers;
    }
    sinceConsumedMs = 0;
    lastFrame = frame;
    frameDrawnAtMs = input.drawAtMs;
  } else {
    sinceConsumedMs += presenceDt;
  }

  let calibration = state.calibration;
  let calibrationCompleted = false;
  if (calibration.phase !== 'complete') {
    const step = stepCalibration(calibration, { pointers: cameraPointers, frameConsumed: consumed, head: landmarks }, presenceDt);
    calibration = step.state;
    calibrationCompleted = step.events.some((event) => event.kind === 'completed');
  }

  // Step 6: one Mapping for every wrist, rebuilt only when the transform changed.
  const transform = calibration.result === null ? baseTransform(config.playAspect) : calibration.result.transform;
  const { mapping, mappingParams } = mappingFor(state, config, transform);
  const pointers = toScreenInputs(cameraPointers, config.activeWrists, mapping);

  const next: InputState = {
    config,
    calibration,
    head: head.state,
    tracking: trackingStep.state,
    filter,
    mapping,
    mappingParams,
    cameraPointers,
    lastFrame,
    frameDrawnAtMs,
    sinceConsumedMs,
    frozen,
  };
  return {
    state: next,
    pointers,
    headOffset: head.offset,
    presenceDt,
    sessionDt,
    holdActive: trackingStep.holdActive,
    overlayVisible: trackingStep.overlayVisible,
    oneWristHint: trackingStep.oneWristHint,
    trackingEvents: trackingStep.events,
    newFrame: consumed,
    frameDrawnAtMs,
    calibrationCompleted,
  };
}

/**
 * A calibration control from the screen. The result says whether calibration completed. Retry also clears the head view,
 * which keeps no data of an earlier painting.
 */
export function applyInputAction<S extends InputState>(state: S, action: InputAction): { state: S; completed: boolean } {
  const step =
    action.kind === 'retry'
      ? retryCalibration(state.calibration)
      : action.kind === 'wholeScreen'
        ? chooseWholeScreen(state.calibration)
        : skipHeadView(state.calibration);
  const completed = step.events.some((event) => event.kind === 'completed');
  return {
    state: {
      ...state,
      calibration: step.state,
      head: action.kind === 'retry' ? createHeadView() : state.head,
    },
    completed,
  };
}
