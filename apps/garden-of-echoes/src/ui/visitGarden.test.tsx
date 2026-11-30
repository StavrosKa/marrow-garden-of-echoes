// @vitest-environment jsdom
// The saved garden on Home (bloom-garden requirement 8; design section 8.5). Home shows the saved plants with "Visit my garden"
// and "Start a new journey"; a visit goes through the camera screen as any session does and starts at Bloom; a new journey
// starts at the Lantern Glade; Home's "Try without camera" starts a new journey (owner decision of 2026-11-30).
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GARDEN_COPY } from '../copy/garden';
import type { GardenStore } from '../stages/bloom/gardenStore';
import { encodeGarden } from '../stages/bloom/saveFormat';
import { App } from './App';
import { Home } from './Home';

const hoisted = vi.hoisted(() => ({ next: null as ((timestamp: number) => void) | null }));

vi.mock('world-view/pixi', () => ({
  createSceneManager: () => ({
    start: async () => undefined,
    dispose: () => undefined,
    setTargets: () => undefined,
    setTargetColour: () => undefined,
  }),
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
vi.mock('../audio/gardenAudio', () => ({
  createGardenAudio: () => ({
    setMuted: () => undefined,
    setVolume: () => undefined,
    start: () => undefined,
    playNote: () => undefined,
    playEcho: () => undefined,
    dispose: () => undefined,
  }),
}));
vi.mock('../audio/tonePlayer', () => ({ createTonePlayer: () => ({}) }));

let getUserMedia: ReturnType<typeof vi.fn>;
const ORIGINAL = Object.getOwnPropertyDescriptor(globalThis.navigator, 'mediaDevices');

beforeEach(() => {
  hoisted.next = null;
  getUserMedia = vi.fn(() => Promise.reject(new Error('the camera is not used in this test')));
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
});

afterEach(() => {
  if (ORIGINAL !== undefined) Object.defineProperty(globalThis.navigator, 'mediaDevices', ORIGINAL);
  else Reflect.deleteProperty(globalThis.navigator, 'mediaDevices');
});

const GARDEN = { strokes: [{ points: [[0.1, 0.5], [0.5, 0.2], [0.9, 0.5]] as [number, number][], seed: 3, colour: 'bloomPink' as const }] };

function storeWith(text: string | null): GardenStore {
  let value = text;
  return { read: () => value, write: (next) => void (value = next) };
}

/** Runs the stage's first frame, which starts its stage, and returns the stage it shows. */
function firstStage(): string | null {
  const callback = hoisted.next;
  if (callback === null) throw new Error('the stage asked for no frame');
  act(() => callback(16));
  return document.querySelector('main.garden-stage')?.getAttribute('data-stage') ?? null;
}

describe('Home with a saved garden (bloom-garden Req 8)', () => {
  it('8.1: shows the saved plants, "Visit my garden" and "Start a new journey" as real buttons, and keeps "Try without camera"', () => {
    render(<Home garden={GARDEN} onVisit={() => undefined} onStart={() => undefined} onTryWithout={() => undefined} />);
    expect(screen.getByRole('img', { name: GARDEN_COPY.home.preview })).toBeTruthy();
    expect(document.querySelectorAll('[data-testid="garden-preview"] [data-testid="plant"]')).toHaveLength(1);
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.visit }).tagName).toBe('BUTTON');
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.newJourney }).tagName).toBe('BUTTON');
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.noCamera }).tagName).toBe('BUTTON');
    expect(screen.queryByRole('button', { name: GARDEN_COPY.home.start })).toBeNull();
  });

  it('8.4: with no garden, or an empty one, Home is as before', () => {
    const { unmount } = render(<Home garden={null} onVisit={() => undefined} onStart={() => undefined} onTryWithout={() => undefined} />);
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.start })).toBeTruthy();
    expect(screen.queryByRole('button', { name: GARDEN_COPY.home.visit })).toBeNull();
    unmount();
    render(<Home garden={{ strokes: [] }} onVisit={() => undefined} onStart={() => undefined} onTryWithout={() => undefined} />);
    expect(screen.queryByRole('img', { name: GARDEN_COPY.home.preview })).toBeNull();
  });

  it('8.4: a spoiled saved value shows Home as before', () => {
    render(<App gardenStore={storeWith('{"v":9}')} />);
    expect(screen.getByRole('button', { name: GARDEN_COPY.home.start })).toBeTruthy();
  });

  it('8.2: "Visit my garden" goes through the camera screen, and its "Try without camera" starts at Bloom with the plants', async () => {
    render(<App gardenStore={storeWith(encodeGarden(GARDEN))} />);
    await userEvent.click(screen.getByRole('button', { name: GARDEN_COPY.home.visit }));
    // The camera screen comes first, as for any session (product.md: a returning player calibrates again).
    await userEvent.click(screen.getByRole('button', { name: GARDEN_COPY.home.noCamera }));
    expect(firstStage()).toBe('bloom');
    act(() => hoisted.next?.(32));
    expect(document.querySelector('[data-testid="plant"]')?.getAttribute('data-points')).toBe('0.1,0.5 0.5,0.2 0.9,0.5');
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('8.3: "Start a new journey", and Home\'s "Try without camera", start at the Lantern Glade', async () => {
    const { unmount } = render(<App gardenStore={storeWith(encodeGarden(GARDEN))} />);
    await userEvent.click(screen.getByRole('button', { name: GARDEN_COPY.home.noCamera }));
    expect(firstStage()).toBe('lantern-glade');
    unmount();
    hoisted.next = null;
    render(<App gardenStore={storeWith(encodeGarden(GARDEN))} />);
    await userEvent.click(screen.getByRole('button', { name: GARDEN_COPY.home.newJourney }));
    await userEvent.click(screen.getByRole('button', { name: GARDEN_COPY.home.noCamera }));
    expect(firstStage()).toBe('lantern-glade');
  });
});
