// @vitest-environment jsdom
// The lantern round in camera mode, with a fake camera source (garden-level 4.1, 10.5; commit A). The hand is a fake: each
// frame it goes to the active lantern's centre, read from the layer the stage draws, or leaves the play area when no lantern
// is active. The left wrist and the right wrist each run the same round on a one-slot reach.
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TUNING, type WristId } from 'marrow/core';
import type { CameraPlay } from '../input/cameraPlay';
import { createInputState, stepInputFrame, type InputFrameStep } from '../session/inputFrame';
import { oneWristFixture, PLAY_ASPECT } from '../session/reachFixtures';
import { createSettingsStore } from 'marrow/react';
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

const FRAME_MS = 100;
const MAX_FRAMES = 1500;

function runFrames(timestampMs: number): void {
  const callbacks = [...hoisted.frames.values()];
  hoisted.frames.clear();
  act(() => {
    for (const callback of callbacks) callback(timestampMs);
  });
}

/** A camera play whose last step the test sets before each frame. */
function playWith(wrist: WristId, base: InputFrameStep) {
  let current: InputFrameStep = base;
  const play: CameraPlay = {
    start: () => undefined,
    recover: () => undefined,
    beginCalibration: () => undefined,
    retryCalibration: () => undefined,
    skipHeadView: () => undefined,
    setPaused: () => undefined,
    subscribe: () => () => undefined,
    state: () => current.state,
    last: () => current,
    frame: () => null,
    previewStream: () => null,
    dispose: () => undefined,
  };
  return {
    play,
    set(pointers: InputFrameStep['pointers'], t: number) {
      // A new object each frame: the stage uses each step once.
      current = { ...base, presenceDt: FRAME_MS, sessionDt: FRAME_MS, pointers: [...pointers], newFrame: false, frameDrawnAtMs: t };
    },
    wrist,
  };
}

/** The centre of the active lantern, read from the layer the stage writes (the percentages of its style). */
function activeCentre(): { x: number; y: number; id: string } | null {
  const element = document.querySelector<HTMLElement>('[data-target][data-active="yes"]');
  if (element === null) return null;
  const left = Number.parseFloat(element.style.left);
  const top = Number.parseFloat(element.style.top);
  return { x: (left / 100) * PLAY_ASPECT, y: top / 100, id: element.dataset.target ?? '' };
}

describe.each(['left', 'right'] as const)('the lantern round, %s wrist alone, one usable slot (commit A)', (wrist) => {
  beforeEach(() => {
    hoisted.frames.clear();
  });

  it('a hand that dwells on each active lantern in turn lights all four; a hand that stays still lights no next one', () => {
    const fixture = oneWristFixture(wrist, 1);
    const base = stepInputFrame(
      createInputState({
        mode: 'camera',
        activeWrists: [wrist],
        playAspect: PLAY_ASPECT,
        frameAspect: 4 / 3,
        demand: { slots: [], n: 1, r: TUNING.hitRadius, m: 0 },
        tuning: TUNING,
      }),
      { rawDtMs: FRAME_MS, paused: false, hidden: false, frame: null, drawAtMs: 0 },
    );
    const hand = playWith(wrist, base);
    const reach = { grids: fixture.grids, activeWrists: [wrist], mapping: fixture.mapping };
    render(<GardenStage stage="lantern-glade" camera={hand.play} calibrated={reach} settings={createSettingsStore({ prefix: `test.lanterns.${wrist}.`, prefersReducedMotion: false, storage: null })} />);

    const activeOrder: string[] = [];
    let sharedFrames = 0;
    let t = 0;
    for (let frame = 0; frame < MAX_FRAMES; frame++) {
      t += FRAME_MS;
      // Two drawn targets on one point (their style left and top) in one frame is the fault of commit A.
      const drawn = [...document.querySelectorAll<HTMLElement>('[data-target]')].map((element) => `${element.style.left}|${element.style.top}`);
      if (new Set(drawn).size !== drawn.length) sharedFrames += 1;
      const active = activeCentre();
      if (active !== null && activeOrder.at(-1) !== active.id) activeOrder.push(active.id);
      hand.set(
        active === null ? [{ wrist, valid: false }] : [{ wrist, valid: true, pos: { x: active.x, y: active.y } }],
        t,
      );
      runFrames(t);
      // Four lanterns have been active in turn: a few more frames let the last one light and the stage move on.
      if (activeOrder.length === 4 && frame > MAX_FRAMES / 2) break;
    }
    expect(sharedFrames, 'frames with two drawn targets on one point').toBe(0);
    expect(activeOrder).toEqual(['lantern-0', 'lantern-1', 'lantern-2', 'lantern-3']);
  });
});
