// @vitest-environment jsdom
// Bloom on the stage screen (bloom-garden design sections 8.3, 8.4; requirements 2.7, 6.2, 6.3, 7.5, 10.6). The frame loop runs
// by hand, the pointer comes from a fake Pointer Source, and the Pixi scene and the audio are replaced, as in the other stage
// tests. The garden store is given to the stage, so a test decides whether a save succeeds.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { makeMapping, TUNING } from 'marrow/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GARDEN_COPY } from '../copy/garden';
import { GARDEN_KEY, type GardenStore } from '../stages/bloom/gardenStore';
import { encodeGarden } from '../stages/bloom/saveFormat';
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
  createPointerSource: () => ({ start: async (): Promise<void> => undefined, latest: () => hoisted.pose, dispose: (): void => undefined }),
}));
vi.mock('../audio/gardenAudio', () => ({
  createGardenAudio: () => ({
    setMuted: (): void => undefined,
    setVolume: (): void => undefined,
    start: (): void => undefined,
    playNote: (): void => undefined,
    playEcho: (): void => undefined,
    dispose: (): void => undefined,
  }),
}));
vi.mock('../audio/tonePlayer', () => ({ createTonePlayer: () => ({}) }));
vi.mock('world-view/pixi', () => ({
  createSceneManager: () => ({
    start: async (): Promise<void> => undefined,
    setTargets: (): void => undefined,
    setTargetColour: (): void => undefined,
    dispose: (): void => undefined,
  }),
}));

const ASPECT = 16 / 9;
const STEP = TUNING.maxClockStepMs;
const MAPPING = makeMapping({ playAspect: ASPECT, frameAspect: ASPECT, gain: 1, centre: { x: ASPECT / 2, y: 0.5 } });
let clock = 0;

function runFrame(): void {
  const callback = hoisted.next;
  if (callback === null) throw new Error('the stage asked for no frame');
  clock += STEP;
  hoisted.next = null;
  act(() => callback(clock));
}

const phase = (): string | null => document.querySelector('main.garden-stage')?.getAttribute('data-phase') ?? null;
const line = (): string => document.querySelector('.garden-instruction')?.textContent ?? '';

function centreOf(id: string): { x: number; y: number } {
  const marker = document.querySelector<HTMLElement>(`[data-target="${id}"]`);
  if (marker === null) throw new Error(`no marker ${id}`);
  return { x: (Number.parseFloat(marker.style.left) / 100) * ASPECT, y: Number.parseFloat(marker.style.top) / 100 };
}

function handAt(point: { x: number; y: number }): void {
  hoisted.pose = { landmarks: { rightWrist: { pos: MAPPING.toCamera(point), valid: true } } };
}

/** Holds the hand on a control until `done`, following its marker, or the frames run out. */
function holdOn(id: string, done: () => boolean, frames = 200): void {
  for (let i = 0; i < frames && !done(); i++) {
    if (document.querySelector(`[data-target="${id}"]`) !== null) handAt(centreOf(id));
    runFrame();
  }
}

/** A store in memory, which can be made to fail. */
function memoryStore(fail = false): GardenStore & { value: string | null } {
  const store = {
    value: null as string | null,
    read: (): string | null => {
      if (fail) throw new Error('SecurityError');
      return store.value;
    },
    write: (text: string): void => {
      if (fail) throw new Error('QuotaExceededError');
      store.value = text;
    },
  };
  return store;
}

describe('Bloom on the stage screen', () => {
  beforeEach(() => {
    clock = 0;
    hoisted.next = null;
    hoisted.pose = null;
  });

  it('6.2, 10.6: "Saved" shows only after a read-back, in the aria-live line, and moves the session to SAVED', () => {
    const store = memoryStore();
    render(<GardenStage stage="bloom" gardenStore={store} />);
    runFrame();
    expect(phase()).toBe('BLOOM');
    holdOn('bloom:save', () => line() === GARDEN_COPY.bloom.saved);
    expect(line()).toBe(GARDEN_COPY.bloom.saved);
    expect(document.querySelector('.garden-instruction')?.getAttribute('aria-live')).toBe('polite');
    expect(store.value).toBe(encodeGarden({ strokes: [] }));
    runFrame();
    expect(phase()).toBe('SAVED');
  });

  it('6.3: a store that throws shows the storage line, and the session stays in BLOOM', () => {
    render(<GardenStage stage="bloom" gardenStore={memoryStore(true)} />);
    runFrame();
    holdOn('bloom:save', () => line() === GARDEN_COPY.bloom.unavailable);
    expect(line()).toBe(GARDEN_COPY.bloom.unavailable);
    for (let i = 0; i < 5; i++) runFrame();
    expect(phase()).toBe('BLOOM');
  });

  it('7.5: there is no end card in SAVED; the garden stays, with its controls', () => {
    render(<GardenStage stage="bloom" gardenStore={memoryStore()} />);
    runFrame();
    holdOn('bloom:save', () => phase() === 'SAVED');
    expect(phase()).toBe('SAVED');
    expect(document.querySelector('[data-testid="end-card"]')).toBeNull();
    handAt({ x: 0.02, y: 0.02 });
    runFrame();
    expect(document.querySelector('[data-target="bloom:draw"][data-active="yes"]')).not.toBeNull();
  });

  it('8.3: a saved garden in the store is in Bloom when it starts, drawn fully grown', () => {
    const store = memoryStore();
    store.value = encodeGarden({ strokes: [{ points: [[0.1, 0.5], [0.9, 0.5]], seed: 4, colour: 'bloomPink' }] });
    render(<GardenStage stage="bloom" gardenStore={store} />);
    runFrame();
    runFrame();
    const plant = document.querySelector('[data-testid="plant"]');
    expect(plant?.getAttribute('data-points')).toBe('0.1,0.5 0.9,0.5');
    expect(plant?.getAttribute('data-grow')).toBe('1.0000');
  });

  it('9.1: ?start=bloom (no store given) loads the garden saved in localStorage, and shows Bloom at depth scale 1', () => {
    localStorage.setItem(GARDEN_KEY, encodeGarden({ strokes: [{ points: [[0.2, 0.3], [0.7, 0.6]], seed: 9, colour: 'spiritBlue' }] }));
    try {
      render(<GardenStage stage="bloom" />);
      runFrame();
      runFrame();
      expect(document.querySelector('[data-testid="plant"]')?.getAttribute('data-points')).toBe('0.2,0.3 0.7,0.6');
      // The hit circle of a control at scale 1 is half the hit radius of the help level (0.045 of the height; owner, 2026-12-03): 2r of 100%.
      const draw = document.querySelector<HTMLElement>('[data-target="bloom:draw"]');
      expect(Number.parseFloat(draw?.style.height ?? '0')).toBeCloseTo(TUNING.hitRadius * 0.5 * 2 * 100, 3);
    } finally {
      localStorage.removeItem(GARDEN_KEY);
    }
  });

  it('2.7: while drawing, the Stop button acts at once', () => {
    render(<GardenStage stage="bloom" gardenStore={memoryStore()} />);
    runFrame();
    holdOn('bloom:draw', () => line() === GARDEN_COPY.bloom.drawing);
    expect(line()).toBe(GARDEN_COPY.bloom.drawing);
    const stop = screen.getAllByRole('button', { name: GARDEN_COPY.bloom.keyStop }).find((b) => b.getAttribute('data-bloom-key') === 'stop');
    if (stop === undefined) throw new Error('no Stop button');
    fireEvent.click(stop);
    runFrame();
    expect(line()).toBe(GARDEN_COPY.bloom.idle);
  });
});
