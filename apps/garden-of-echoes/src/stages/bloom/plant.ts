// Plant generation (bloom-garden design section 4; requirements 4.1 to 4.4). Pure and deterministic: a plant depends only
// on the stroke's points, its seed and its colour. It reads positions and arc length, never what the stroke looks like as a
// picture: there is no recognition (Req 4.3). Every part stays inside the area extended by plantMargin (Req 4.4), because
// every part starts on the stem, which lies in the area, and no leaf or bloom is larger than the margin.
import { nextUnit, seedRng, type Rng } from 'marrow/challenges';
import type { GardenPoint, PlantColour } from './garden';
import { BLOOM_TUNING, type BloomTuning } from './tuning';

export interface Leaf {
  /** Where the leaf joins the stem. */
  readonly at: GardenPoint;
  /** Direction of the leaf from its base, in radians, in garden coordinates (y down). */
  readonly angle: number;
  readonly length: number;
  readonly width: number;
  readonly tone: 'foliage' | 'foliageLit';
}

export interface Bloom {
  readonly at: GardenPoint;
  readonly radius: number;
  readonly petals: number;
  /** The rotation of the first petal, in radians. */
  readonly turn: number;
}

export interface Plant {
  readonly stem: readonly GardenPoint[];
  readonly leaves: readonly Leaf[];
  readonly blooms: readonly Bloom[];
  readonly colour: PlantColour;
}

/** Leaves sit at a spacing of leafSpacing, give or take this share of it. */
const SPACING_JITTER = 0.3;
/** A leaf leaves the stem at this angle from the stem's direction, give or take LEAF_ANGLE_JITTER (radians). */
const LEAF_ANGLE = (50 * Math.PI) / 180;
const LEAF_ANGLE_JITTER = (10 * Math.PI) / 180;
/** A leaf's width is this share of its length (the shape of a leaf, not a tuning value). */
const LEAF_WIDTH_MIN = 0.35;
const LEAF_WIDTH_MAX = 0.5;
const PETALS_MIN = 5;
const PETALS_MAX = 7;

type Tuning = Pick<BloomTuning, 'leafSpacing' | 'leafLengthMin' | 'leafLengthMax' | 'bloomRadiusMin' | 'bloomRadiusMax'>;

/** A draw source over one generator, so the order of draws is the only thing that decides a plant. */
function drawer(seed: number): { unit: () => number; between: (min: number, max: number) => number } {
  let rng: Rng = seedRng(seed);
  const unit = (): number => {
    const draw = nextUnit(rng);
    rng = draw.rng;
    return draw.value;
  };
  return { unit, between: (min, max) => min + (max - min) * unit() };
}

const lengthOf = (a: GardenPoint, b: GardenPoint): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The point and the stem direction at arc length s along the stem (0 <= s <= total). */
function pointAt(stem: readonly GardenPoint[], s: number): { at: GardenPoint; direction: number } {
  let left = s;
  for (let i = 1; i < stem.length; i++) {
    const a = stem[i - 1] as GardenPoint;
    const b = stem[i] as GardenPoint;
    const piece = lengthOf(a, b);
    if (piece > 0 && (left <= piece || i === stem.length - 1)) {
      const t = Math.min(left / piece, 1);
      return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], direction: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    left -= piece;
  }
  const end = stem[stem.length - 1] as GardenPoint;
  return { at: end, direction: 0 };
}

/** The plant that grows from a stroke. The same points, seed and colour always give the same plant (Req 4.2). */
export function growPlant(points: readonly GardenPoint[], seed: number, colour: PlantColour, tuning: Tuning = BLOOM_TUNING): Plant {
  const draw = drawer(seed);
  const stem = points.map((p): GardenPoint => [p[0], p[1]]);

  let total = 0;
  for (let i = 1; i < stem.length; i++) total += lengthOf(stem[i - 1] as GardenPoint, stem[i] as GardenPoint);

  const leaves: Leaf[] = [];
  let s = tuning.leafSpacing / 2;
  let side = draw.unit() < 0.5 ? 1 : -1;
  while (total >= tuning.leafSpacing && s <= total) {
    const { at, direction } = pointAt(stem, s);
    const length = draw.between(tuning.leafLengthMin, tuning.leafLengthMax);
    leaves.push({
      at,
      angle: direction + side * (LEAF_ANGLE + draw.between(-LEAF_ANGLE_JITTER, LEAF_ANGLE_JITTER)),
      length,
      width: length * draw.between(LEAF_WIDTH_MIN, LEAF_WIDTH_MAX),
      tone: draw.unit() < 0.5 ? 'foliage' : 'foliageLit',
    });
    side = -side;
    s += tuning.leafSpacing * (1 + draw.between(-SPACING_JITTER, SPACING_JITTER));
  }

  const bloomAt = (at: GardenPoint): Bloom => {
    const petals = PETALS_MIN + Math.min(Math.floor(draw.unit() * (PETALS_MAX - PETALS_MIN + 1)), PETALS_MAX - PETALS_MIN);
    return {
      at,
      radius: draw.between(tuning.bloomRadiusMin, tuning.bloomRadiusMax),
      petals,
      turn: draw.unit() * ((2 * Math.PI) / petals),
    };
  };
  const first = stem[0] as GardenPoint;
  const last = stem[stem.length - 1] as GardenPoint;
  // Two ends closer than one bloom radius share one bloom, at the last point.
  const blooms = lengthOf(first, last) < tuning.bloomRadiusMin ? [bloomAt(last)] : [bloomAt(first), bloomAt(last)];

  return { stem, leaves, blooms, colour };
}
