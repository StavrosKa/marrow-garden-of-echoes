// @vitest-environment jsdom
// The dwell ring of the stage (garden-level requirement 17.15). The stage runs on fake frames, as the pause test does: the
// test decides the time of each frame and where the hand is. The ring is read from the DOM. The Pixi scene and the audio
// are replaced, because they need a browser canvas and sound.
import { act, cleanup, render } from '@testing-library/react';
import { makeMapping, TUNING, type DwellState } from 'marrow/core';
import { createSettingsStore } from 'marrow/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrawnTarget } from '../session/stageDriver';
import { dwellRingsOf } from './DwellRing';
import { GardenStage } from './GardenStage';
const hoisted = vi.hoisted(() => ({
  next: null as ((timestamp: number) => void) | null,
  pose: null as null | { readonly landmarks: { readonly rightWrist: { readonly pos: { x: number; y: number }; readonly valid: boolean } } },
}));
vi.mock('./frames', () => ({
  browserFrames: {
    request: (callback: (timestamp: number) => void): number => {
      hoisted.next = callback;
      return 1;
    },
    cancel: (): void => undefined,
  },
}));
vi.mock('marrow/input', () => ({
  createPointerSource: () => ({
    start: async (): Promise<void> => undefined,
    latest: () => hoisted.pose,
    dispose: (): void => undefined,
  }),
}));
vi.mock('../audio/gardenAudio', () => ({
  createGardenAudio: () => ({
    setMuted: (): void => undefined,
    setVolume: (): void => undefined,
    start: (): void => undefined,
    playNote: (): void => undefined,
    dispose: (): void => undefined,
  }),
}));
vi.mock('../audio/tonePlayer', () => ({
  createTonePlayer: () => ({}),
}));
vi.mock('world-view/pixi', () => ({
  createSceneManager: () => ({
    start: async (): Promise<void> => undefined,
    setTargets: (): void => undefined,
    setTargetColour: (): void => undefined,
    dispose: (): void => undefined,
  }),
}));
const ASPECT = 16 / 9;
/** One frame of the stage's loop: the largest step the clocks allow, so no frame is clamped. */
const STEP = TUNING.maxClockStepMs;
const DWELL_MS = TUNING.dwellMs;
const MAPPING = makeMapping({ playAspect: ASPECT, frameAspect: ASPECT, gain: 1, centre: { x: ASPECT / 2, y: 0.5 } });
const TARGET = 'lantern-0';
const FAR_CORNER = { x: 0.01, y: 0.01 };
const MAX_FRAMES = 200;
let clock = 0;
function runFrame(): void {
  const callback = hoisted.next;
  if (callback === null) throw new Error('the stage asked for no frame');
  clock += STEP;
  hoisted.next = null;
  act(() => callback(clock));
}
function marker(id: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-target="${id}"]`);
  if (element === null) throw new Error(`no marker ${id}`);
  return element;
}
/** The lantern's centre in play-area units, read from its marker (the drawn centre). */
function centreOf(id: string): { x: number; y: number } {
  const element = marker(id);
  return { x: (Number.parseFloat(element.style.left) / 100) * ASPECT, y: Number.parseFloat(element.style.top) / 100 };
}
function handAt(point: { x: number; y: number }): void {
  hoisted.pose = { landmarks: { rightWrist: { pos: MAPPING.toCamera(point), valid: true } } };
}
/** Holds the hand on the target's centre for some frames. The head view moves the target, so the centre is read each frame. */
function holdOn(id: string, frames: number): void {
  for (let i = 0; i < frames; i++) {
    handAt(centreOf(id));
    runFrame();
  }
}
function playToFirstLantern(): void {
  runFrame();
  for (let i = 0; i < MAX_FRAMES && document.querySelector(`[data-target="${TARGET}"][data-active="yes"]`) === null; i++) {
    runFrame();
  }
  if (document.querySelector(`[data-target="${TARGET}"][data-active="yes"]`) === null) throw new Error('the lantern never became active');
}
function ringOf(id: string): Element | null {
  return document.querySelector(`[data-dwell-ring="${id}"]`);
}
function progressOf(id: string): number {
  const ring = ringOf(id);
  if (ring === null) throw new Error(`no ring for ${id}`);
  return Number(ring.getAttribute('data-progress'));
}
function lit(id: string): string | null {
  return document.querySelector(`[data-target="${id}"]`)?.getAttribute('data-lit') ?? null;
}
beforeEach(() => {
  clock = 0;
  hoisted.next = null;
  hoisted.pose = null;
});
afterEach(() => {
  cleanup();
});
describe('dwell ring (garden-level requirement 17.15)', () => {
  it('17.15: the ring appears at the start of a dwell and its progress rises by one frame of the dwell each frame', () => {
    render(<GardenStage stage="lantern-glade" />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    expect(ringOf(TARGET), 'the ring during the dwell').not.toBeNull();
    const before = progressOf(TARGET);
    holdOn(TARGET, 1);
    const after = progressOf(TARGET);
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeCloseTo(STEP / DWELL_MS, 6);
    // The arc is drawn from the progress: the dash offset is 1 minus the progress.
    const arc = ringOf(TARGET)?.querySelectorAll('circle')[1];
    expect(Number(arc?.getAttribute('stroke-dashoffset'))).toBeCloseTo(1 - after, 6);
  });
  it('17.15: the ring is gone when the dwell completes, on the frame the lantern lights', () => {
    render(<GardenStage stage="lantern-glade" />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    let progressBeforeLit = 0;
    for (let i = 0; i < MAX_FRAMES && lit(TARGET) === 'no'; i++) {
      progressBeforeLit = progressOf(TARGET);
      holdOn(TARGET, 1);
    }
    expect(lit(TARGET)).toBe('yes');
    expect(ringOf(TARGET), 'the ring after completion').toBeNull();
    // The frame before completion was the last one short of dwellMs.
    expect(progressBeforeLit).toBeLessThan(1);
    expect(progressBeforeLit * DWELL_MS + STEP).toBeGreaterThanOrEqual(DWELL_MS - 1e-6);
  });
  it('17.15: the ring is gone on the frame the pointer leaves the target, and the dwell does not select', () => {
    render(<GardenStage stage="lantern-glade" />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    expect(ringOf(TARGET)).not.toBeNull();
    handAt(FAR_CORNER);
    runFrame();
    expect(ringOf(TARGET), 'the ring after the pointer leaves').toBeNull();
    expect(lit(TARGET)).toBe('no');
  });
  it('17.15: the ring is hidden from the frame the hand is outside the target, and comes back when it returns', () => {
    render(<GardenStage stage="lantern-glade" />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    const progressBefore = progressOf(TARGET);
    handAt(FAR_CORNER);
    runFrame();
    expect(ringOf(TARGET)).toBeNull();
    // Back on the target inside the outside window: the same hold goes on, so the ring returns at the same progress.
    holdOn(TARGET, 1);
    expect(ringOf(TARGET)).not.toBeNull();
    expect(progressOf(TARGET)).toBeGreaterThanOrEqual(progressBefore);
  });
  it('17.15: the ring is a DOM SVG at the marker centre, aria-hidden, with no text and no pointer events', () => {
    render(<GardenStage stage="lantern-glade" />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    const ring = ringOf(TARGET);
    expect(ring).not.toBeNull();
    expect(ring?.tagName.toLowerCase()).toBe('svg');
    expect(ring?.getAttribute('aria-hidden')).toBe('true');
    expect((ring as HTMLElement).style.pointerEvents).toBe('none');
    expect(ring?.textContent).toBe('');
    expect(ring?.parentElement?.getAttribute('data-testid')).toBe('play-area');
    // The ring sits where the marker sits, so it follows the target and the head view the marker follows.
    const element = ring as HTMLElement;
    expect(element.style.left).toBe(marker(TARGET).style.left);
    expect(element.style.top).toBe(marker(TARGET).style.top);
    // The marker still exists and is still the hit target the e2e tests aim at.
    expect(marker(TARGET).style.pointerEvents).toBe('none');
  });
  it('17.15: the dwell timing is unchanged with the ring present: the progress steps one frame of dwellMs each time, and the lantern lights after dwellMs', () => {
    render(<GardenStage stage="lantern-glade" />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    const start = progressOf(TARGET);
    const frames = Math.ceil((1 - start) / (STEP / DWELL_MS));
    holdOn(TARGET, frames - 1);
    expect(lit(TARGET)).toBe('no');
    holdOn(TARGET, 1);
    expect(lit(TARGET)).toBe('yes');
  });
  it('17.15: Reduced motion shows the ring and its progress, with no animation class', () => {
    const settings = createSettingsStore({ prefix: 'garden-ring-reduced.', prefersReducedMotion: true });
    expect(settings.get().motion).toBe('reduced');
    render(<GardenStage stage="lantern-glade" settings={settings} />);
    playToFirstLantern();
    holdOn(TARGET, 3);
    const before = progressOf(TARGET);
    holdOn(TARGET, 1);
    expect(progressOf(TARGET)).toBeGreaterThan(before);
    expect(ringOf(TARGET)?.getAttribute('class')).toBe('garden-dwell-ring');
  });
});
describe('dwellRingsOf (the ring rule)', () => {
  const CENTRE = { x: 0.5, y: 0.5 };
  const RADIUS = 0.05;
  const target: DrawnTarget = { id: TARGET, shape: 'lantern', index: 0, lit: false, active: true, centre: CENTRE, radius: RADIUS };
  /** A dwell state with one held target, whose owner, outside and invalid timers the test sets. */
  function dwellWith(overrides: { owner?: 'right' | null; outsideMs?: number; invalidMs?: number }): DwellState {
    return {
      cfg: { dwellMs: DWELL_MS, outsideWindowMs: 1, invalidWindowMs: 1 },
      targets: [
        {
          targetId: TARGET,
          activationId: 'a',
          owner: 'right',
          progressMs: 300,
          outsideMs: 0,
          invalidMs: 0,
          usedActivations: [],
          latch: [],
          ...overrides,
        },
      ],
    };
  }
  it('a held target with its pointer inside has a ring at its progress', () => {
    expect(dwellRingsOf(dwellWith({}), [target])).toEqual([{ id: TARGET, centre: CENTRE, radius: RADIUS, progress: 300 / DWELL_MS }]);
  });
  it('no ring without an owner, while outside, while invalid, or without a drawn centre', () => {
    expect(dwellRingsOf(dwellWith({ owner: null }), [target])).toEqual([]);
    expect(dwellRingsOf(dwellWith({ outsideMs: 20 }), [target])).toEqual([]);
    expect(dwellRingsOf(dwellWith({ invalidMs: 20 }), [target])).toEqual([]);
    expect(dwellRingsOf(dwellWith({}), [{ ...target, centre: null }])).toEqual([]);
  });
});
