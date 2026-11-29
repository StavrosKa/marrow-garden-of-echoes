// The camera play of the game (garden-level design 10). It owns one camera run (cameraRun.ts), one animation-frame loop, and
// the input pipeline state (session/inputFrame.ts). The loop starts with the camera and runs until dispose, so calibration
// and the stage read the same pipeline: the calibration keeps its state when the stage mounts (Req 11, 13.1). Each
// animation frame gives its step to the listeners. Only the two calls of a click (`start`, `recover`) touch the camera.
import type { PoseFrame } from 'marrow/core';
import type { HandChoice } from 'marrow/react';
import type { Demand, Tuning, WristId } from 'marrow/core';
import { applyInputAction, createInputState, stepInputFrame, type InputFrameStep, type InputState } from '../session/inputFrame';
import { createCameraRun, type CameraRun, type CreateCameraSource } from './cameraRun';
import type { StartOutcome } from 'marrow/input';

/** The wrists a hand choice uses (garden-level 13.1; the playground maps them the same way). */
export function wristsOf(hand: HandChoice): WristId[] {
  if (hand === 'both') return ['left', 'right'];
  return [hand];
}

export interface CameraPlayDeps {
  readonly basePath: string;
  readonly createCameraSource: CreateCameraSource;
  readonly getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  readonly requestFrame: (callback: (timestampMs: number) => void) => number;
  readonly cancelFrame: (handle: number) => void;
  /** The play area's aspect (A). */
  readonly playAspect: number;
  /** The calibration's demand: the slots of the stage that needs the most targets at once (garden-level 13.2). */
  readonly demand: Demand;
  readonly tuning: Tuning;
  /** Whether the page is hidden. The default reads `document.hidden`. */
  readonly hidden?: () => boolean;
}

export type CameraPlayListener = (step: InputFrameStep | null) => void;

export interface CameraPlay {
  /** Starts the camera. Call it from the click. `onOutcome` receives the run's one outcome. */
  start(onOutcome: (outcome: StartOutcome) => void): void;
  /** Restarts the camera from a click, keeping the calibration (the tracking overlay's Recover). */
  recover(onOutcome: (outcome: StartOutcome) => void): void;
  /** Begins calibration for a hand choice. It starts on the first camera frame. */
  beginCalibration(hand: HandChoice): void;
  /** Restarts the painting of the calibration (Retry). */
  retryCalibration(): void;
  /** "Skip head view" in the calm hold. */
  skipHeadView(): void;
  /** Pause (a suspension flag of the pipeline). */
  setPaused(paused: boolean): void;
  /** Gives each frame's step to the listener. It also runs when the preview changes, with the last step or null. */
  subscribe(listener: CameraPlayListener): () => void;
  /** The state of the last frame, or null before calibration has a frame. */
  state(): InputState | null;
  /** The newest camera frame of the current run, for the preview skeleton (commit C). Null before the first frame. */
  frame(): PoseFrame | null;
  /** The last frame's step, or null. */
  last(): InputFrameStep | null;
  /** The camera's stream while a run has one, for the preview. */
  previewStream(): MediaStream | null;
  /** Stops the loop and disposes the camera run. Its tracks stop. Calling it again does nothing. */
  dispose(): void;
}

const defaultHidden = (): boolean => (typeof document === 'undefined' ? false : document.hidden);

export function createCameraPlay(deps: CameraPlayDeps): CameraPlay {
  const listeners = new Set<CameraPlayListener>();
  const hidden = deps.hidden ?? defaultHidden;
  let activeWrists: WristId[] | null = null;
  let state: InputState | null = null;
  let last: InputFrameStep | null = null;
  let paused = false;
  let lastTs: number | null = null;
  let handle: number | null = null;
  let alive = true;

  function emit(step: InputFrameStep | null): void {
    for (const listener of [...listeners]) listener(step);
  }

  const run: CameraRun = createCameraRun({
    basePath: deps.basePath,
    createCameraSource: deps.createCameraSource,
    getUserMedia: deps.getUserMedia,
    onPreview: () => emit(last),
  });

  function schedule(): void {
    if (alive && handle === null) handle = deps.requestFrame(tick);
  }

  function tick(timestampMs: number): void {
    handle = null;
    if (!alive) return;
    const frame = run.latest();
    const rawDtMs = lastTs === null ? 0 : timestampMs - lastTs;
    lastTs = timestampMs;
    // The state is made on the first frame, so the frame's aspect is the camera's real one (garden-level 13.1).
    if (state === null && activeWrists !== null && frame !== null) {
      state = createInputState({
        mode: 'camera',
        activeWrists,
        playAspect: deps.playAspect,
        frameAspect: frame.aspect,
        demand: deps.demand,
        tuning: deps.tuning,
      });
    }
    if (state !== null) {
      last = stepInputFrame(state, { rawDtMs, paused, hidden: hidden(), frame, drawAtMs: timestampMs });
      state = last.state;
      emit(last);
    }
    schedule();
  }

  function begin(onOutcome: (outcome: StartOutcome) => void): void {
    run.start(onOutcome);
    schedule();
  }

  return {
    start: begin,
    recover: begin,
    beginCalibration(hand) {
      activeWrists = wristsOf(hand);
      state = null;
      last = null;
    },
    retryCalibration() {
      if (state !== null) state = applyInputAction(state, { kind: 'retry' }).state;
    },
    skipHeadView() {
      if (state !== null) state = applyInputAction(state, { kind: 'skipHeadView' }).state;
    },
    setPaused(next) {
      paused = next;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    state: () => state,
    frame: () => run.latest(),
    last: () => last,
    previewStream: () => run.previewStream(),
    dispose() {
      if (!alive) return;
      alive = false;
      if (handle !== null) deps.cancelFrame(handle);
      handle = null;
      run.dispose();
      listeners.clear();
    },
  };
}
