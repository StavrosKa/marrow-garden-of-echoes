// Where the garden is kept (bloom-garden design section 5.2; requirements 6.1 to 6.3, 6.5). The rules and tests use the
// GardenStore port; only browserGardenStore touches localStorage. A store may throw on any call (storage blocked, full, or
// missing), and loadGarden and saveGarden turn every throw into a plain result, so nothing reaches the player as an error.
import type { Garden } from './garden';
import { decodeGarden, encodeGarden } from './saveFormat';

/** The one key the garden is kept under. Nothing else is ever written. */
export const GARDEN_KEY = 'marrow.gardenOfEchoes.garden';

export interface GardenStore {
  /** The stored text, or null when there is none. May throw. */
  read(): string | null;
  /** Replaces the stored text. May throw. */
  write(text: string): void;
}

export type SaveResult = 'saved' | 'unavailable';

/**
 * The store over the browser's localStorage. Reaching `localStorage` itself can throw (blocked site data), so the lookup
 * happens inside each call, where loadGarden and saveGarden catch it.
 */
export function browserGardenStore(): GardenStore {
  return {
    read: () => globalThis.localStorage.getItem(GARDEN_KEY),
    write: (text) => globalThis.localStorage.setItem(GARDEN_KEY, text),
  };
}

/** The saved garden, or null when there is none or it is not valid (Req 6.5). The stored value is left as it is. */
export function loadGarden(store: GardenStore): Garden | null {
  try {
    return decodeGarden(store.read());
  } catch {
    return null;
  }
}

/** Writes the garden and reads it back. 'saved' only when the read-back equals what was written (Req 6.2, 6.3). */
export function saveGarden(store: GardenStore, garden: Garden): SaveResult {
  const text = encodeGarden(garden);
  try {
    store.write(text);
    return store.read() === text ? 'saved' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
