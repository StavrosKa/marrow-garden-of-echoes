// The frame driver of the input playground (design section 3, Req 2.7, 8.2, 8.4, 9, 10, 11, 16.7, 17, 18). The input
// pipeline (steps 1 to 6) is in session/inputFrame.ts, shared with the game. This file adds the playground's dwell
// (step 7) and the animation-frame loop around it.
//   7. Dwell on presenceDt with the screen pointers and the hit areas of this tick (Req 17).
import { createDwell, stepDwell, type DwellEvent, type DwellState, type HitArea } from 'marrow/core';
import {
  applyInputAction,
  createInputState,
  stepInputFrame,
  type InputAction,
  type InputConfig,
  type InputFrameInput,
  type InputFrameStep,
  type InputState,
} from '../session/inputFrame';
import type { PoseFrame } from 'marrow/core';

/** The fixed setup of one playground run (the input pipeline's config). */
export type DriverConfig = InputConfig;

/** The calibration controls that change the state outside a tick. */
export type DriverAction = InputAction;

/** The pipeline's state plus the playground's dwell. */
export interface DriverState extends InputState {
  readonly dwell: DwellState;
}

/** One tick's input: the pipeline's input and the open hit areas. */
export interface DriverInput extends InputFrameInput {
  /** The hit areas of the targets that are still open. */
  readonly hitAreas: readonly HitArea[];
}

/** What one step returns to the caller, and what the playground draws. */
export interface DriverStep extends Omit<InputFrameStep, 'state'> {
  readonly state: DriverState;
  readonly dwellEvents: readonly DwellEvent[];
}

/** The playground's applyDriverAction is the shared one. */
export const applyDriverAction = applyInputAction;

/** The state before the first frame, with the dwell. */
export function createDriver(config: DriverConfig): DriverState {
  return { ...createInputState(config), dwell: createDwell(config.tuning) };
}

/** One step for one animation frame: the shared pipeline, then the dwell on its pointers. */
export function stepFrameDriver(state: DriverState, input: DriverInput): DriverStep {
  const step = stepInputFrame(state, input);
  const dwell = stepDwell(state.dwell, { dt: step.presenceDt, pointers: step.pointers, hitAreas: input.hitAreas });
  return {
    ...step,
    state: { ...step.state, dwell: dwell.state },
    dwellEvents: dwell.events,
  };
}

/** What the loop reads at the start of each tick. */
export interface FrameReading {
  readonly paused: boolean;
  readonly hidden: boolean;
  readonly frame: PoseFrame | null;
  readonly hitAreas: readonly HitArea[];
}

export interface FrameLoopOptions {
  /** The state to step, or null while no calibration run exists. An idle loop keeps asking for frames and steps nothing. */
  readonly initial: DriverState | null;
  /** Called on every tick with the tick's frame time. Its reading is the input of that tick. */
  readonly read: (timestampMs: number) => FrameReading;
  readonly onStep: (step: DriverStep) => void;
  readonly requestFrame: (callback: (timestampMs: number) => void) => number;
  readonly cancelFrame: (handle: number) => void;
}

export interface FrameLoop {
  /** The current state, or null while idle. */
  readonly state: () => DriverState | null;
  /** Replaces the state. The next tick has raw delta 0, so a new run does not count the time before it. */
  readonly replace: (next: DriverState | null) => void;
  /** Applies a calibration control. Returns whether calibration completed; false while idle. */
  readonly act: (action: DriverAction) => boolean;
  /** Stops the loop and cancels the pending frame. Calling it again does nothing. */
  readonly stop: () => void;
}

/**
 * Runs `stepFrameDriver` once per animation frame. The first tick of a run has raw delta 0; later ticks use the
 * difference of the frame timestamps, which the Clocks clamp.
 */
export function startFrameLoop(options: FrameLoopOptions): FrameLoop {
  let state: DriverState | null = options.initial;
  let previousMs: number | null = null;
  let pending: number | null = null;
  let stopped = false;
  const tick = (timestampMs: number): void => {
    pending = null;
    if (stopped) return;
    // `read` runs on every tick, idle or not, so a caller can start a run from the frame it reads (the camera
    // start of 17.8). The raw delta is taken after it, so a run that starts in this tick counts 0.
    const reading = options.read(timestampMs);
    if (state !== null) {
      const rawDtMs = previousMs === null ? 0 : timestampMs - previousMs;
      const step = stepFrameDriver(state, {
        rawDtMs,
        paused: reading.paused,
        hidden: reading.hidden,
        frame: reading.frame,
        drawAtMs: timestampMs,
        hitAreas: reading.hitAreas,
      });
      state = step.state;
      options.onStep(step);
    }
    previousMs = timestampMs;
    if (!stopped) pending = options.requestFrame(tick);
  };
  pending = options.requestFrame(tick);
  return {
    state: () => state,
    replace: (next) => {
      state = next;
      previousMs = null;
    },
    act: (action) => {
      if (state === null) return false;
      const result = applyInputAction(state, action);
      state = result.state;
      return result.completed;
    },
    stop: () => {
      stopped = true;
      if (pending !== null) options.cancelFrame(pending);
      pending = null;
    },
  };
}
