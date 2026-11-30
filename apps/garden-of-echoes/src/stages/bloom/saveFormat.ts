// The saved form of a garden, version 1 (bloom-garden design section 5.1; requirements 6.1, 6.4 to 6.6). Pure.
//
//   { "v": 1, "strokes": [ { "p": [[x, y], ...], "s": seed, "c": colour } ] }
//
// It holds only the version and, per stroke, its points, seed and colour: no camera data, pose, timing or calibration
// (Req 6.4). decodeGarden accepts a value only when every part is valid and gives null otherwise, so a garden is loaded
// whole or not at all (Req 6.5). It never throws. Keys are strict, so a later format must change "v".
import { COLOUR_CYCLE, quantise, type Garden, type GardenPoint, type PlantColour, type Stroke } from './garden';
import { BLOOM_TUNING } from './tuning';

export const SAVE_VERSION = 1;
const MAX_SEED = 0xffffffff;

interface SavedStroke {
  readonly p: readonly (readonly [number, number])[];
  readonly s: number;
  readonly c: PlantColour;
}

/** The text a save writes. */
export function encodeGarden(garden: Garden): string {
  const strokes: SavedStroke[] = garden.strokes.map((stroke) => ({
    p: stroke.points.map(([x, y]) => [x, y] as const),
    s: stroke.seed,
    c: stroke.colour,
  }));
  return JSON.stringify({ v: SAVE_VERSION, strokes });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** True when the object has exactly these keys. */
const hasExactKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean => {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
};

/** A stored coordinate: finite, in 0..1, with at most the stored decimals. */
const isCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 && quantise(value) === value;

function decodePoint(value: unknown): GardenPoint | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [x, y] = value as unknown[];
  return isCoordinate(x) && isCoordinate(y) ? [x, y] : null;
}

function decodeStroke(value: unknown): Stroke | null {
  if (!isRecord(value) || !hasExactKeys(value, ['p', 's', 'c'])) return null;
  const { p, s, c } = value;
  if (!Array.isArray(p) || p.length < 2 || p.length > BLOOM_TUNING.maxPoints) return null;
  if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s > MAX_SEED) return null;
  if (typeof c !== 'string' || !(COLOUR_CYCLE as readonly string[]).includes(c)) return null;
  const points: GardenPoint[] = [];
  for (const item of p as unknown[]) {
    const point = decodePoint(item);
    if (point === null) return null;
    points.push(point);
  }
  return { points, seed: s, colour: c as PlantColour };
}

/** The garden in a saved text, or null when the text is missing, not JSON, of another version, or invalid in any part. */
export function decodeGarden(text: string | null): Garden | null {
  if (typeof text !== 'string') return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value) || !hasExactKeys(value, ['v', 'strokes']) || value.v !== SAVE_VERSION) return null;
  const list = value.strokes;
  if (!Array.isArray(list) || list.length > BLOOM_TUNING.maxStrokes) return null;
  const strokes: Stroke[] = [];
  for (const item of list as unknown[]) {
    const stroke = decodeStroke(item);
    if (stroke === null) return null;
    strokes.push(stroke);
  }
  return { strokes };
}
