import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { insideGarden, quantise, type GardenPoint } from './garden';
import { simplifyStroke } from './simplify';
import { BLOOM_TUNING } from './tuning';

// Requirements 3.7 and 5.2: a kept stroke has 2 to maxPoints points for any input length, its ends are the input's ends
// (quantised), and its points are inside the garden with no consecutive duplicates.
const RUNS = 300;
const genUnit = fc.double({ min: 0, max: 1, noNaN: true });
const genPoint: fc.Arbitrary<GardenPoint> = fc.tuple(genUnit, genUnit);
const genStroke = fc.array(genPoint, { minLength: 1, maxLength: 3000 });
const genMax = fc.constantFrom(BLOOM_TUNING.maxPoints, 2, 3, 16);

/** A wiggly stroke of n points, which RDP cannot reduce much at the first tolerance. */
const zigzag = (n: number): GardenPoint[] => Array.from({ length: n }, (_, i) => [i / n, i % 2 === 0 ? 0.4 : 0.6] as GardenPoint);

describe('stroke simplification properties (stages/bloom/simplify.ts)', () => {
  it('5.2: at most maxPoints and at least 2 points, ends kept, inside the garden, no repeats', () => {
    fc.assert(
      fc.property(genStroke, genMax, (points, maxPoints) => {
        const out = simplifyStroke(points, { simplifyEpsilon: BLOOM_TUNING.simplifyEpsilon, maxPoints });
        if (out === null) return;
        expect(out.length).toBeGreaterThanOrEqual(2);
        expect(out.length).toBeLessThanOrEqual(maxPoints);
        const first = points[0] as GardenPoint;
        const last = points[points.length - 1] as GardenPoint;
        expect(out[0]).toEqual([quantise(first[0]), quantise(first[1])]);
        expect(out[out.length - 1]).toEqual([quantise(last[0]), quantise(last[1])]);
        for (let i = 0; i < out.length; i++) {
          const p = out[i] as GardenPoint;
          expect(insideGarden(p)).toBe(true);
          if (i > 0) expect(p).not.toEqual(out[i - 1]);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('3.7: a stroke drops only when its quantised ends coincide', () => {
    fc.assert(
      fc.property(genStroke, (points) => {
        const out = simplifyStroke(points);
        const first = points[0] as GardenPoint;
        const last = points[points.length - 1] as GardenPoint;
        const sameEnds = quantise(first[0]) === quantise(last[0]) && quantise(first[1]) === quantise(last[1]);
        if (out === null) expect(sameEnds).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('stroke simplification examples (stages/bloom/simplify.ts)', () => {
  it('a long zigzag of 2000 points comes down to 128 at most', () => {
    const out = simplifyStroke(zigzag(2000));
    expect(out).not.toBeNull();
    expect((out as GardenPoint[]).length).toBeLessThanOrEqual(BLOOM_TUNING.maxPoints);
  });

  it('a straight line keeps only its ends', () => {
    const line: GardenPoint[] = Array.from({ length: 50 }, (_, i) => [i / 49, 0.5]);
    expect(simplifyStroke(line)).toEqual([
      [0, 0.5],
      [1, 0.5],
    ]);
  });

  it('a single point, or points that round to one, grow nothing', () => {
    expect(simplifyStroke([[0.5, 0.5]])).toBeNull();
    expect(simplifyStroke([[0.50001, 0.5], [0.50002, 0.5]])).toBeNull();
  });
});
