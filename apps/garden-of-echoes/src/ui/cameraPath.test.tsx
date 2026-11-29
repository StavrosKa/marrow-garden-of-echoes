// @vitest-environment jsdom
// The camera path of the App (garden-level requirements 3.2, 3.3, 3.4, 11.1 to 11.4; task 13.1). Every camera is a fake
// Camera Source that records its calls, and every animation frame is run by hand from a queue. No test opens a camera.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraSourceOptions, StartOutcome } from 'marrow/input';
import type { PoseFrame } from 'marrow/core';
import { GARDEN_COPY } from '../copy/garden';
import { gardenMarrowCopy } from '../copy/gardenMarrowCopy';
import { App } from './App';

const hoisted = vi.hoisted(() => {
  /** A fake Camera Source: its start asks for the camera at once, and its frame and outcome are the test's to set. */
  class FakeSource {
    starts = 0;
    disposed = 0;
    frame: PoseFrame | null = null;
    finish: ((outcome: StartOutcome) => void) | null = null;
    constructor(readonly options: CameraSourceOptions) {}
    start(): Promise<StartOutcome> {
      this.starts += 1;
      void this.options.getUserMedia?.({ video: true, audio: false });
      return new Promise((resolve) => {
        this.finish = resolve;
      });
    }
    latest(): PoseFrame | null {
      return this.frame;
    }
    dispose(): void {
      this.disposed += 1;
    }
  }
  return {
    sources: [] as FakeSource[],
    FakeSource,
    frames: new Map<number, (timestampMs: number) => void>(),
    nextHandle: 1,
  };
});

vi.mock('marrow/input', () => ({
  createCameraSource: (options: CameraSourceOptions) => {
    const source = new hoisted.FakeSource(options);
    hoisted.sources.push(source);
    return source;
  },
  createPointerSource: () => ({ start: async () => undefined, latest: () => null, dispose: () => undefined }),
}));
vi.mock('world-view/pixi', () => ({
  createSceneManager: () => ({ start: async () => undefined, dispose: () => undefined, setTargets: () => undefined, setTargetColour: () => undefined }),
}));
vi.mock('./frames', () => ({
  browserFrames: {
    request: (callback: (timestampMs: number) => void) => {
      const handle = hoisted.nextHandle;
      hoisted.nextHandle += 1;
      hoisted.frames.set(handle, callback);
      return handle;
    },
    cancel: (handle: number) => {
      hoisted.frames.delete(handle);
    },
  },
}));
vi.mock('../audio/gardenAudio', () => ({
  createGardenAudio: () => ({ setMuted: () => undefined, setVolume: () => undefined, start: () => undefined, playNote: () => undefined, dispose: () => undefined }),
}));
vi.mock('../audio/tonePlayer', () => ({ createTonePlayer: () => ({}) }));

const ORIGINAL = Object.getOwnPropertyDescriptor(globalThis.navigator, 'mediaDevices');
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  hoisted.sources.length = 0;
  hoisted.frames.clear();
  getUserMedia = vi.fn(() => new Promise<MediaStream>(() => undefined));
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
});

afterEach(() => {
  if (ORIGINAL !== undefined) Object.defineProperty(globalThis.navigator, 'mediaDevices', ORIGINAL);
  else Reflect.deleteProperty(globalThis.navigator, 'mediaDevices');
});

/** Runs every queued animation frame once, at the given time. */
function runFrames(timestampMs: number): void {
  const callbacks = [...hoisted.frames.values()];
  hoisted.frames.clear();
  act(() => {
    for (const callback of callbacks) callback(timestampMs);
  });
}

/** A pose frame with both wrists valid, in the middle of the camera frame. */
function poseFrame(t: number): PoseFrame {
  const at = { x: 0.5, y: 0.5 };
  const valid = { pos: at, valid: true };
  return {
    t,
    aspect: 4 / 3,
    landmarks: {
      leftWrist: valid,
      rightWrist: valid,
      nose: { pos: { x: 0.5, y: 0.3 }, valid: true },
      leftShoulder: { pos: { x: 0.65, y: 0.5 }, valid: true },
      rightShoulder: { pos: { x: 0.35, y: 0.5 }, valid: true },
    },
  };
}

/** The source the App made last. The camera is requested from a click, so the source exists after one. */
function lastSource(): InstanceType<typeof hoisted.FakeSource> {
  const source = hoisted.sources.at(-1);
  if (source === undefined) throw new Error('no camera source was made');
  return source;
}

/** Home, Start, then "Use the camera". Returns the user-event handle. */
async function askForCamera(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: GARDEN_COPY.home.start }));
  await user.click(await screen.findByRole('button', { name: gardenMarrowCopy.camera.useCamera }));
  return user;
}

describe('the camera is requested only from a click, after Start (requirements 3.2)', () => {
  it('Start and the explanation request no camera; "Use the camera" makes one request, inside its click', async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: GARDEN_COPY.home.start }));
    expect(hoisted.sources).toHaveLength(0);
    expect(getUserMedia).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: gardenMarrowCopy.camera.useCamera }));
    expect(hoisted.sources).toHaveLength(1);
    expect(lastSource().starts).toBe(1);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});

describe('a camera that is ready reaches calibration (requirements 3.4, 11)', () => {
  it('ready leads to the hand choice; the chosen hand starts calibration, which shows the sentence and the ring', async () => {
    const user = await askForCamera();
    lastSource().finish?.('ready');
    await user.click(await screen.findByRole('radio', { name: gardenMarrowCopy.hands.both }));
    await user.click(await screen.findByRole('button', { name: gardenMarrowCopy.hands.continue }));
    // Calibration waits for the first camera frame, then it draws the screen with the sentence and the ring (Req 11.3, 11.2).
    lastSource().frame = poseFrame(16);
    runFrames(16);
    expect(await screen.findByText(GARDEN_COPY.calibrate.edge)).toBeTruthy();
    expect(screen.getByRole('img', { name: gardenMarrowCopy.instructions.painting })).toBeTruthy();
    expect(screen.queryByText(GARDEN_COPY.label.simulated)).toBeNull();
  });
});

describe('a denied or missing camera enters simulated input with its label (requirements 3.3)', () => {
  it('a denied camera shows the simulated label on the stage', async () => {
    await askForCamera();
    lastSource().finish?.('denied');
    expect(await screen.findByText(GARDEN_COPY.label.simulated)).toBeTruthy();
  });

  it('a missing camera shows the simulated label on the stage', async () => {
    await askForCamera();
    lastSource().finish?.('no-camera');
    expect(await screen.findByText(GARDEN_COPY.label.simulated)).toBeTruthy();
  });
});

describe('every camera track stops when the camera is left (requirement 21.4)', () => {
  it('pagehide disposes the camera while the page is leaving', async () => {
    await askForCamera();
    expect(lastSource().disposed).toBe(0);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(lastSource().disposed).toBe(1);
  });

  it('"Try without camera" on the permission screen disposes the source, and so stops its tracks', async () => {
    const user = await askForCamera();
    expect(lastSource().disposed).toBe(0);
    await user.click(screen.getByRole('button', { name: gardenMarrowCopy.camera.tryWithout }));
    expect(lastSource().disposed).toBe(1);
    expect(await screen.findByText(GARDEN_COPY.label.simulated)).toBeTruthy();
  });
});
