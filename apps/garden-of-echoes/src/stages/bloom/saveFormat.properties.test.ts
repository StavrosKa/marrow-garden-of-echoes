import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { COLOUR_CYCLE, insideGarden, type Garden, type GardenPoint, type PlantColour, type Stroke } from './garden';
import { growPlant } from './plant';
import { decodeGarden, encodeGarden, SAVE_VERSION } from './saveFormat';
import { simplifyStroke } from './simplify';
import { BLOOM_TUNING } from './tuning';

// Requirements 6.5 and 6.6, steering 10.7: save then load gives the same garden and the same plants, and any other text
// loads as a whole valid garden or as nothing, never as part of one, and never throws.
const RUNS = 300;
const genUnit = fc.double({ min: 0, max: 1, noNaN: true });
const genPoints = fc
  .array(fc.tuple(genUnit, genUnit), { minLength: 2, maxLength: 300 })
  .map((raw) => simplifyStroke(raw))
  .filter((s): s is GardenPoint[] => s !== null);
const genStroke: fc.Arbitrary<Stroke> = fc.record({
  points: genPoints,
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  colour: fc.constantFrom<PlantColour>(...COLOUR_CYCLE),
});
const genGarden: fc.Arbitrary<Garden> = fc.record({ strokes: fc.array(genStroke, { maxLength: BLOOM_TUNING.maxStrokes }) });

/** An independent check of a loaded garden: the limits and the ranges of the saved form. */
function isWhole(garden: Garden): boolean {
  if (garden.strokes.length > BLOOM_TUNING.maxStrokes) return false;
  return garden.strokes.every(
    (s) =>
      s.points.length >= 2 &&
      s.points.length <= BLOOM_TUNING.maxPoints &&
      s.points.every(insideGarden) &&
      Number.isInteger(s.seed) &&
      s.seed >= 0 &&
      s.seed <= 0xffffffff &&
      COLOUR_CYCLE.includes(s.colour),
  );
}

type Json = Record<string, unknown>;

/** One way to spoil a valid save. Every one of them must make the load give null. */
type Spoil = (saved: Json, text: string, pick: number) => string;
const firstStroke = (saved: Json): Json => (saved.strokes as Json[])[0] as Json;
const spoils: Record<string, Spoil> = {
  'removed version': (saved) => JSON.stringify({ strokes: saved.strokes }),
  'unknown version': (saved) => JSON.stringify({ ...saved, v: SAVE_VERSION + 1 }),
  'added top key': (saved) => JSON.stringify({ ...saved, camera: [1, 2, 3] }),
  'strokes not an array': (saved) => JSON.stringify({ ...saved, strokes: {} }),
  'too many strokes': (saved) =>
    JSON.stringify({ ...saved, strokes: Array.from({ length: BLOOM_TUNING.maxStrokes + 1 }, () => firstStroke(saved)) }),
  'removed stroke key': (saved) => {
    const rest = { ...firstStroke(saved) };
    delete rest.s;
    return JSON.stringify({ ...saved, strokes: [rest] });
  },
  'added stroke key': (saved) => JSON.stringify({ ...saved, strokes: [{ ...firstStroke(saved), pose: 1 }] }),
  'seed out of range': (saved, _t, pick) => JSON.stringify({ ...saved, strokes: [{ ...firstStroke(saved), s: pick % 2 === 0 ? -1 : 2 ** 32 }] }),
  'seed not whole': (saved) => JSON.stringify({ ...saved, strokes: [{ ...firstStroke(saved), s: 1.5 }] }),
  'unknown colour': (saved) => JSON.stringify({ ...saved, strokes: [{ ...firstStroke(saved), c: 'night' }] }),
  'point out of range': (saved, _t, pick) => {
    const stroke = firstStroke(saved);
    const points = [...(stroke.p as number[][])];
    points[pick % points.length] = [1.5, 0.5];
    return JSON.stringify({ ...saved, strokes: [{ ...stroke, p: points }] });
  },
  'point with five decimals': (saved) => {
    const stroke = firstStroke(saved);
    return JSON.stringify({ ...saved, strokes: [{ ...stroke, p: [[0.12345, 0.5], ...(stroke.p as number[][]).slice(1)] }] });
  },
  'one point only': (saved) => {
    const stroke = firstStroke(saved);
    return JSON.stringify({ ...saved, strokes: [{ ...stroke, p: (stroke.p as number[][]).slice(0, 1) }] });
  },
  'point as text': (saved) => {
    const stroke = firstStroke(saved);
    return JSON.stringify({ ...saved, strokes: [{ ...stroke, p: ['0.1,0.2', ...(stroke.p as number[][]).slice(1)] }] });
  },
  'cut text': (_saved, text, pick) => text.slice(0, pick % text.length),
};

describe('saved garden properties (stages/bloom/saveFormat.ts)', () => {
  it('6.6: save, load and grow give the same garden and the same plants', () => {
    fc.assert(
      fc.property(genGarden, (garden) => {
        const loaded = decodeGarden(encodeGarden(garden));
        expect(loaded).toEqual(garden);
        const loadedStrokes = (loaded as Garden).strokes;
        garden.strokes.forEach((stroke, i) => {
          const back = loadedStrokes[i] as Stroke;
          expect(growPlant(back.points, back.seed, back.colour)).toEqual(growPlant(stroke.points, stroke.seed, stroke.colour));
        });
      }),
      { numRuns: RUNS },
    );
  });

  it('6.5: any string loads as a whole garden or as nothing, and never throws', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), (text) => {
        const loaded = decodeGarden(text);
        if (loaded !== null) expect(isWhole(loaded)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it('6.5: any JSON value loads as a whole garden or as nothing, and never throws', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const loaded = decodeGarden(JSON.stringify(value) ?? null);
        if (loaded !== null) expect(isWhole(loaded)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it('6.5: a valid save spoiled in any one way loads as nothing', () => {
    const genSaved = genGarden.filter((g) => g.strokes.length > 0);
    fc.assert(
      fc.property(genSaved, fc.constantFrom(...Object.keys(spoils)), fc.nat(), (garden, name, pick) => {
        const text = encodeGarden(garden);
        const spoiled = (spoils[name] as Spoil)(JSON.parse(text) as Json, text, pick);
        expect(decodeGarden(spoiled)).toBeNull();
      }),
      { numRuns: RUNS },
    );
  });
});

describe('saved garden examples (stages/bloom/saveFormat.ts)', () => {
  it('6.4: the saved text holds only the version and, per stroke, points, seed and colour', () => {
    const text = encodeGarden({ strokes: [{ points: [[0.1, 0.2], [0.3, 0.4]], seed: 9, colour: 'echoViolet' }] });
    expect(text).toBe('{"v":1,"strokes":[{"p":[[0.1,0.2],[0.3,0.4]],"s":9,"c":"echoViolet"}]}');
  });

  it('an empty garden round-trips, and a missing value loads as nothing', () => {
    expect(decodeGarden(encodeGarden({ strokes: [] }))).toEqual({ strokes: [] });
    expect(decodeGarden(null)).toBeNull();
    expect(decodeGarden('')).toBeNull();
    expect(decodeGarden('null')).toBeNull();
  });
});
