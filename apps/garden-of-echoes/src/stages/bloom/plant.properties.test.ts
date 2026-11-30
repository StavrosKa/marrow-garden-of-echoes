import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { COLOUR_CYCLE, type GardenPoint, type PlantColour } from './garden';
import { growPlant, type Plant } from './plant';
import { simplifyStroke } from './simplify';
import { BLOOM_TUNING } from './tuning';

// Requirements 4.2 to 4.4: the same stroke, seed and colour give the same plant, and every part of a plant stays inside
// the drawing area extended by plantMargin. Strokes are generated as the game keeps them: simplified and quantised.
const RUNS = 300;
const MARGIN = BLOOM_TUNING.plantMargin;
const genUnit = fc.double({ min: 0, max: 1, noNaN: true });
const genRaw = fc.array(fc.tuple(genUnit, genUnit), { minLength: 2, maxLength: 400 });
const genStroke = genRaw.map((raw) => simplifyStroke(raw)).filter((s): s is GardenPoint[] => s !== null);
const genSeed = fc.integer({ min: 0, max: 0xffffffff });
const genColour = fc.constantFrom<PlantColour>(...COLOUR_CYCLE);

const inBounds = (x: number, y: number): boolean => x >= -MARGIN && x <= 1 + MARGIN && y >= -MARGIN && y <= 1 + MARGIN;

/** Every point a plant reaches: the stem, each leaf's base and tip, and four extremes of each bloom. */
function extremesOf(plant: Plant): [number, number][] {
  const out: [number, number][] = plant.stem.map((p) => [p[0], p[1]]);
  for (const leaf of plant.leaves) {
    out.push([leaf.at[0], leaf.at[1]]);
    out.push([leaf.at[0] + Math.cos(leaf.angle) * leaf.length, leaf.at[1] + Math.sin(leaf.angle) * leaf.length]);
  }
  for (const bloom of plant.blooms) {
    const [x, y] = bloom.at;
    out.push([x - bloom.radius, y], [x + bloom.radius, y], [x, y - bloom.radius], [x, y + bloom.radius]);
  }
  return out;
}

describe('plant generation properties (stages/bloom/plant.ts)', () => {
  it('4.2: the same points, seed and colour always give the same plant', () => {
    fc.assert(
      fc.property(genStroke, genSeed, genColour, (stroke, seed, colour) => {
        const copy = stroke.map((p): GardenPoint => [p[0], p[1]]);
        expect(growPlant(copy, seed, colour)).toEqual(growPlant(stroke, seed, colour));
      }),
      { numRuns: RUNS },
    );
  });

  it('4.4: every part lies inside the area extended by plantMargin', () => {
    fc.assert(
      fc.property(genStroke, genSeed, genColour, (stroke, seed, colour) => {
        for (const [x, y] of extremesOf(growPlant(stroke, seed, colour))) expect(inBounds(x, y)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });

  it('4.3: leaves and blooms keep their tuned sizes, and every plant has one or two blooms', () => {
    fc.assert(
      fc.property(genStroke, genSeed, genColour, (stroke, seed, colour) => {
        const plant = growPlant(stroke, seed, colour);
        expect(plant.colour).toBe(colour);
        expect(plant.stem).toEqual(stroke);
        expect([1, 2]).toContain(plant.blooms.length);
        for (const leaf of plant.leaves) {
          expect(leaf.length).toBeGreaterThanOrEqual(BLOOM_TUNING.leafLengthMin);
          expect(leaf.length).toBeLessThanOrEqual(BLOOM_TUNING.leafLengthMax);
          expect(leaf.width).toBeLessThan(leaf.length);
        }
        for (const bloom of plant.blooms) {
          expect(bloom.radius).toBeGreaterThanOrEqual(BLOOM_TUNING.bloomRadiusMin);
          expect(bloom.radius).toBeLessThanOrEqual(BLOOM_TUNING.bloomRadiusMax);
          expect(bloom.petals).toBeGreaterThanOrEqual(5);
          expect(bloom.petals).toBeLessThanOrEqual(7);
        }
      }),
      { numRuns: RUNS },
    );
  });
});

describe('plant generation examples (stages/bloom/plant.ts)', () => {
  it('a stem shorter than one leaf spacing has no leaves', () => {
    const plant = growPlant(
      [
        [0.5, 0.5],
        [0.5 + BLOOM_TUNING.leafSpacing / 2, 0.5],
      ],
      7,
      'bloomPink',
    );
    expect(plant.leaves).toEqual([]);
    expect(plant.blooms).toHaveLength(2);
  });

  it('two ends closer than a bloom radius share one bloom at the last point', () => {
    const loop: GardenPoint[] = [
      [0.5, 0.5],
      [0.7, 0.3],
      [0.9, 0.5],
      [0.7, 0.7],
      [0.501, 0.5],
    ];
    const plant = growPlant(loop, 11, 'spiritBlue');
    expect(plant.blooms).toHaveLength(1);
    expect(plant.blooms[0]?.at).toEqual([0.501, 0.5]);
    expect(plant.leaves.length).toBeGreaterThan(0);
  });

  it('leaves alternate sides along a straight stem', () => {
    const plant = growPlant(
      [
        [0.1, 0.5],
        [0.9, 0.5],
      ],
      3,
      'echoViolet',
    );
    const sides = plant.leaves.map((leaf) => Math.sign(Math.sin(leaf.angle)));
    for (let i = 1; i < sides.length; i++) expect(sides[i]).toBe(-(sides[i - 1] as number));
  });

  it('another seed gives another plant from the same stroke', () => {
    const stroke: GardenPoint[] = [
      [0.1, 0.8],
      [0.5, 0.2],
      [0.9, 0.8],
    ];
    expect(growPlant(stroke, 1, 'bloomPink')).not.toEqual(growPlant(stroke, 2, 'bloomPink'));
  });
});
