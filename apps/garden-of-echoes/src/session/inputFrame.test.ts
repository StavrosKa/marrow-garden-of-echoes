// The head view with camera input (garden-level task 13.4, the deferred 11.8; marrow-input requirements 9.1 to 9.10). The
// neutral nose and shoulder width come from the calibration result, and the offset follows the nose on the presence clock.
import { describe, expect, it } from 'vitest';
import { TUNING, type CalibrationResult, type PoseFrame, type Vec2 } from 'marrow/core';
import { createInputState, stepInputFrame, type InputConfig, type InputFrameStep, type InputState } from './inputFrame';

const ASPECT = 4 / 3;
const STEP_MS = 100;
const CONFIG: InputConfig = {
  mode: 'camera',
  activeWrists: ['right'],
  playAspect: 16 / 9,
  frameAspect: ASPECT,
  demand: { slots: [], n: 1, r: TUNING.hitRadius, m: 0 },
  tuning: TUNING,
};
const NEUTRAL_NOSE: Vec2 = { x: 0.5, y: 0.3 };
const SHOULDER_WIDTH = 0.3;
/** Enough steps for the smoothing to settle at the offset, with room for the dead zone. */
const SETTLE_STEPS = 40;

/** A frame with the nose at `nose` (null: lost) and the shoulders valid, and no wrist in view. */
function frameWithNose(nose: Vec2 | null, t: number): PoseFrame {
  const absent = { pos: { x: 0, y: 0 }, valid: false };
  return {
    t,
    aspect: ASPECT,
    landmarks: {
      leftWrist: absent,
      rightWrist: absent,
      nose: nose === null ? absent : { pos: nose, valid: true },
      leftShoulder: { pos: { x: 0.5 + SHOULDER_WIDTH / 2, y: 0.5 }, valid: true },
      rightShoulder: { pos: { x: 0.5 - SHOULDER_WIDTH / 2, y: 0.5 }, valid: true },
    },
  };
}

/** A calibrated state: the calibration result carries the neutral head, or null for a skipped head view. */
function calibratedWith(head: CalibrationResult['head']): InputState {
  const state = createInputState(CONFIG);
  const result: CalibrationResult = {
    grids: state.calibration.grids,
    transform: { gain: 1, centre: { x: 0.5, y: 0.5 } },
    head,
  };
  return { ...state, calibration: { ...state.calibration, phase: 'complete', result } };
}

/** One step of the pipeline with the nose at `nose`, at the time `t`. */
function stepWith(state: InputState, nose: Vec2 | null, t: number): InputFrameStep {
  return stepInputFrame(state, { rawDtMs: STEP_MS, paused: false, hidden: false, frame: frameWithNose(nose, t), drawAtMs: t });
}

/** Runs `steps` steps with the nose at `nose`, from time `from`, and returns the last step. */
function run(state: InputState, nose: Vec2 | null, steps: number, from = STEP_MS): InputFrameStep {
  let current = state;
  let last: InputFrameStep | null = null;
  for (let i = 0; i < steps; i++) {
    last = stepWith(current, nose, from + i * STEP_MS);
    current = last.state;
  }
  if (last === null) throw new Error('run needs at least one step');
  return last;
}

describe('the head view with camera input (task 13.4, marrow-input 9.1 to 9.10)', () => {
  it('a nose moved to the camera\'s left moves the offset to the screen\'s right, and a nose moved back reverses it', () => {
    const state = calibratedWith({ nose: NEUTRAL_NOSE, shoulderWidth: SHOULDER_WIDTH });
    const moved = run(state, { x: 0.3, y: NEUTRAL_NOSE.y }, SETTLE_STEPS);
    expect(moved.headOffset.x, 'offset x with the nose on the camera left').toBeGreaterThan(0);
    expect(Math.abs(moved.headOffset.y)).toBeLessThanOrEqual(0.001);
    const back = run(state, { x: 0.7, y: NEUTRAL_NOSE.y }, SETTLE_STEPS);
    expect(back.headOffset.x, 'offset x with the nose on the camera right').toBeLessThan(0);
  });

  it('the nose at its neutral place gives no offset', () => {
    const state = calibratedWith({ nose: NEUTRAL_NOSE, shoulderWidth: SHOULDER_WIDTH });
    const centred = run(state, NEUTRAL_NOSE, SETTLE_STEPS);
    expect(centred.headOffset.x).toBe(0);
    expect(centred.headOffset.y).toBe(0);
  });

  it('a skipped head view gives (0, 0), whatever the nose does', () => {
    const state = calibratedWith(null);
    const offset = run(state, { x: 0.2, y: 0.8 }, SETTLE_STEPS).headOffset;
    expect(Object.is(offset.x, 0)).toBe(true);
    expect(Object.is(offset.y, 0)).toBe(true);
  });

  it('a nose that is lost fades the offset to (0, 0) within headEaseToCentreMs of presence time', () => {
    const state = calibratedWith({ nose: NEUTRAL_NOSE, shoulderWidth: SHOULDER_WIDTH });
    const held = run(state, { x: 0.3, y: NEUTRAL_NOSE.y }, SETTLE_STEPS);
    expect(held.headOffset.x).toBeGreaterThan(0);
    const ease = Math.ceil(TUNING.headEaseToCentreMs / STEP_MS) + 1;
    const lost = run(held.state, null, ease, SETTLE_STEPS * STEP_MS + STEP_MS);
    expect(Object.is(lost.headOffset.x, 0)).toBe(true);
    expect(Object.is(lost.headOffset.y, 0)).toBe(true);
  });
});
