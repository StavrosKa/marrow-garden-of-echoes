// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Garden } from './garden';
import { browserGardenStore, GARDEN_KEY, loadGarden, saveGarden, type GardenStore } from './gardenStore';
import { encodeGarden } from './saveFormat';

const GARDEN: Garden = {
  strokes: [
    { points: [[0.1, 0.2], [0.5, 0.6]], seed: 12, colour: 'bloomPink' },
    { points: [[0.7, 0.7], [0.9, 0.3], [0.95, 0.1]], seed: 99, colour: 'lanternWarm' },
  ],
};

/** A store in memory, which records what was written. */
function memoryStore(initial: string | null = null): GardenStore & { writes: string[] } {
  let value = initial;
  const writes: string[] = [];
  return {
    writes,
    read: () => value,
    write: (text) => {
      writes.push(text);
      value = text;
    },
  };
}

const failing = (message: string): (() => never) => () => {
  throw new Error(message);
};

describe('garden store (stages/bloom/gardenStore.ts)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('6.2: a write that reads back the same is saved, and loads as the same garden', () => {
    const store = memoryStore();
    expect(saveGarden(store, GARDEN)).toBe('saved');
    expect(store.writes).toEqual([encodeGarden(GARDEN)]);
    expect(loadGarden(store)).toEqual(GARDEN);
  });

  it('6.3: a write that throws is unavailable, and nothing throws to the caller', () => {
    const store: GardenStore = { read: () => null, write: failing('QuotaExceededError') };
    expect(saveGarden(store, GARDEN)).toBe('unavailable');
  });

  it('6.3: a read-back that throws or differs is unavailable', () => {
    expect(saveGarden({ read: failing('SecurityError'), write: () => undefined }, GARDEN)).toBe('unavailable');
    expect(saveGarden({ read: () => '{"v":1,"strokes":[]}', write: () => undefined }, GARDEN)).toBe('unavailable');
    expect(saveGarden({ read: () => null, write: () => undefined }, GARDEN)).toBe('unavailable');
  });

  it('6.5: a read that throws, an empty store and a spoiled value all load as nothing, and the value is not removed', () => {
    expect(loadGarden({ read: failing('SecurityError'), write: () => undefined })).toBeNull();
    expect(loadGarden(memoryStore())).toBeNull();
    const spoiled = memoryStore('{"v":2,"strokes":[]}');
    expect(loadGarden(spoiled)).toBeNull();
    expect(spoiled.read()).toBe('{"v":2,"strokes":[]}');
    expect(spoiled.writes).toEqual([]);
  });

  it('6.1: the browser store keeps the garden under its one key', () => {
    const store = browserGardenStore();
    expect(saveGarden(store, GARDEN)).toBe('saved');
    expect(localStorage.getItem(GARDEN_KEY)).toBe(encodeGarden(GARDEN));
    expect(localStorage.length).toBe(1);
    expect(loadGarden(browserGardenStore())).toEqual(GARDEN);
  });

  it('6.3: blocked browser storage is unavailable, not an error', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(failing('QuotaExceededError'));
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(failing('SecurityError'));
    expect(saveGarden(browserGardenStore(), GARDEN)).toBe('unavailable');
    expect(loadGarden(browserGardenStore())).toBeNull();
  });
});
