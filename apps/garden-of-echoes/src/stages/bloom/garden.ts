// The data of a garden (bloom-garden design section 2; requirements 3.4, 4.6, 6.6). Pure: no React, PixiJS, DOM or MediaPipe.
// A garden is a list of strokes. Each stroke keeps its points in garden coordinates (0..1 across the drawing area, origin
// top-left), its seed and its colour, which is all a plant is grown from and all that is saved.

/** A point in garden coordinates: 0..1 across the drawing area, origin top-left. */
export type GardenPoint = readonly [x: number, y: number];

/** The palette colours a plant can take (art-and-motion.md, "Palette and type"). */
export type PlantColour = 'bloomPink' | 'lanternWarm' | 'spiritBlue' | 'echoViolet' | 'spiritGold';

/** Decision 3 of 2026-11-30: stroke i takes COLOUR_CYCLE[i % length]. Undo removes the last stroke, so the cycle steps back. */
export const COLOUR_CYCLE: readonly PlantColour[] = Object.freeze(['bloomPink', 'lanternWarm', 'spiritBlue', 'echoViolet', 'spiritGold']);

export interface Stroke {
  readonly points: readonly GardenPoint[];
  /** An unsigned 32-bit integer, from the session's seeded generator (Req 4.5). */
  readonly seed: number;
  readonly colour: PlantColour;
}

export interface Garden {
  readonly strokes: readonly Stroke[];
}

export const EMPTY_GARDEN: Garden = Object.freeze({ strokes: Object.freeze([]) });

/** The number of decimals a stored coordinate keeps (design section 2, quantisation). */
export const POINT_DECIMALS = 4;
const SCALE = 10 ** POINT_DECIMALS;

/** The colour of the stroke that would be added to a garden that holds `count` strokes. */
export function colourAt(count: number): PlantColour {
  const n = COLOUR_CYCLE.length;
  return COLOUR_CYCLE[((count % n) + n) % n] as PlantColour;
}

/** One coordinate inside 0..1, rounded to POINT_DECIMALS. The result is the number that a save writes and a load reads. */
export function quantise(value: number): number {
  const clamped = Math.min(Math.max(value, 0), 1);
  return Math.round(clamped * SCALE) / SCALE;
}

/** The points quantised, with consecutive duplicates after rounding removed. */
export function quantisePoints(points: readonly GardenPoint[]): GardenPoint[] {
  const out: GardenPoint[] = [];
  for (const [x, y] of points) {
    const point: GardenPoint = [quantise(x), quantise(y)];
    const last = out[out.length - 1];
    if (last === undefined || last[0] !== point[0] || last[1] !== point[1]) out.push(point);
  }
  return out;
}

/** True when the point lies in garden coordinates, edges included. */
export function insideGarden(point: GardenPoint): boolean {
  const [x, y] = point;
  return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1;
}
