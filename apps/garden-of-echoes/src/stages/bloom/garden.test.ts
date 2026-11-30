import { describe, expect, it } from 'vitest';
import { colourAt, COLOUR_CYCLE, insideGarden, quantise, quantisePoints } from './garden';

describe('garden data (stages/bloom/garden.ts)', () => {
  it('4.6: the colour cycle repeats, and stepping back one stroke steps back one colour', () => {
    expect(colourAt(0)).toBe('bloomPink');
    expect(colourAt(COLOUR_CYCLE.length)).toBe(colourAt(0));
    for (let count = 1; count < 2 * COLOUR_CYCLE.length; count++) {
      expect(colourAt(count - 1)).toBe(COLOUR_CYCLE[(count - 1) % COLOUR_CYCLE.length]);
    }
  });

  it('quantises to 4 decimals inside 0..1, and drops repeats that rounding makes', () => {
    expect(quantise(0.123456)).toBe(0.1235);
    expect(quantise(-0.2)).toBe(0);
    expect(quantise(1.7)).toBe(1);
    expect(quantisePoints([[0.10001, 0.2], [0.10002, 0.2], [0.3, 0.4]])).toEqual([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
  });

  it('a point is inside the garden only within 0..1 on both axes', () => {
    expect(insideGarden([0, 1])).toBe(true);
    expect(insideGarden([1.0001, 0.5])).toBe(false);
    expect(insideGarden([0.5, Number.NaN])).toBe(false);
  });
});
