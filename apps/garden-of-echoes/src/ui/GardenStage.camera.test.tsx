// @vitest-environment jsdom
// The stage in camera mode (garden-level requirements 1.4, 1.5, 3.3, 24.4; task 13.3). The camera play is a stub that
// gives one step per test, and the frames of the stage are run by hand. No camera is opened and no Pixi scene is drawn.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TUNING } from 'marrow/core';
import type { CameraPlay } from '../input/cameraPlay';
import { createInputState, stepInputFrame, type InputFrameStep } from '../session/inputFrame';
import { wholeFrameReach } from '../session/wholeFrame';
import { createSettingsStore } from 'marrow/react';
import { GARDEN_COPY } from '../copy/garden';
import { GardenStage } from './GardenStage';

const hoisted = vi.hoisted(() => ({ frames: new Map<number, (t: number) => void>(), next: 1 }));

vi.mock('./frames', () => ({
  browserFrames: {
    request: (callback: (t: number) => void) => {
      const handle = hoisted.next;
      hoisted.next += 1;
      hoisted.frames.set(handle, callback);
      return handle;
    },
    cancel: (handle: number) => {
      hoisted.frames.delete(handle);
    },
  },
}));
vi.mock('marrow/input', () => ({
  createPointerSource: () => ({ start: async () => undefined, latest: () => null, dispose: () => undefined }),
}));
vi.mock('world-view/pixi', () => ({
  createSceneManager: () => ({ start: async () => undefined, dispose: () => undefined, setTargets: () => undefined, setTargetColour: () => undefined }),
}));
vi.mock('../audio/gardenAudio', () => ({
  createGardenAudio: () => ({ setMuted: () => undefined, setVolume: () => undefined, start: () => undefined, playNote: () => undefined, dispose: () => undefined }),
}));
vi.mock('../audio/tonePlayer', () => ({ createTonePlayer: () => ({}) }));

const ASPECT = 16 / 9;
const CONFIG = {
  mode: 'camera' as const,
  activeWrists: ['right' as const],
  playAspect: ASPECT,
  frameAspect: 4 / 3,
  demand: { slots: [], n: 1, r: TUNING.hitRadius, m: 0 },
  tuning: TUNING,
};

/** One camera step with no frame yet: the pipeline is waiting, and nothing is held. */
function stepOf(overrides: Partial<InputFrameStep>): InputFrameStep {
  const step = stepInputFrame(createInputState(CONFIG), { rawDtMs: 16, paused: false, hidden: false, frame: null, drawAtMs: 16 });
  return { ...step, ...overrides };
}

/** A camera play whose last step is the given one. The other calls do nothing. */
function stubPlay(step: InputFrameStep): CameraPlay {
  return {
    start: () => undefined,
    recover: () => undefined,
    beginCalibration: () => undefined,
    retryCalibration: () => undefined,
    skipHeadView: () => undefined,
    setPaused: () => undefined,
    subscribe: () => () => undefined,
    state: () => step.state,
    frame: () => null,
    last: () => step,
    previewStream: () => null,
    dispose: () => undefined,
  };
}

/** Runs every queued animation frame once, at the given time. */
function runFrames(timestampMs: number): void {
  const callbacks = [...hoisted.frames.values()];
  hoisted.frames.clear();
  act(() => {
    for (const callback of callbacks) callback(timestampMs);
  });
}

/** The reach a calibration gives: the whole screen, so every slot is usable. */
function calibratedReach() {
  const reach = wholeFrameReach(ASPECT);
  return { grids: reach.grids, activeWrists: ['right' as const], mapping: reach.mapping };
}

const settings = () => createSettingsStore({ prefix: 'test.camera.stage.', prefersReducedMotion: false, storage: null });

beforeEach(() => {
  hoisted.frames.clear();
});

describe('the stage in camera mode (requirements 3.3, 1.4, 24.4)', () => {
  it('the "Simulated input" label is hidden in camera play', () => {
    render(<GardenStage stage="lantern-glade" camera={stubPlay(stepOf({}))} calibrated={calibratedReach()} settings={settings()} />);
    runFrames(16);
    expect(screen.queryByText(GARDEN_COPY.label.simulated)).toBeNull();
  });

  it('the label still shows in simulated input', () => {
    render(<GardenStage stage="lantern-glade" settings={settings()} />);
    expect(screen.getByText(GARDEN_COPY.label.simulated)).toBeTruthy();
  });

  it('a tracking hold that has shown the overlay shows "Step back into view"', () => {
    const held = stepOf({ holdActive: true, overlayVisible: true });
    render(<GardenStage stage="lantern-glade" camera={stubPlay(held)} calibrated={calibratedReach()} settings={settings()} />);
    runFrames(16);
    expect(screen.getByText(GARDEN_COPY.tracking.step)).toBeTruthy();
  });

  it('no overlay shows before the hold has shown it', () => {
    const held = stepOf({ holdActive: true, overlayVisible: false });
    render(<GardenStage stage="lantern-glade" camera={stubPlay(held)} calibrated={calibratedReach()} settings={settings()} />);
    runFrames(16);
    expect(screen.queryByText(GARDEN_COPY.tracking.step)).toBeNull();
  });

  it('Pause "Recalibrate" in camera mode calls the App, which runs calibration again and returns to the same stage', async () => {
    const onRecalibrate = vi.fn();
    const user = userEvent.setup();
    render(
      <GardenStage stage="lantern-glade" camera={stubPlay(stepOf({}))} calibrated={calibratedReach()} settings={settings()} onRecalibrate={onRecalibrate} />,
    );
    runFrames(16);
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: GARDEN_COPY.pause.recalibrate }));
    expect(onRecalibrate).toHaveBeenCalledTimes(1);
  });
});
