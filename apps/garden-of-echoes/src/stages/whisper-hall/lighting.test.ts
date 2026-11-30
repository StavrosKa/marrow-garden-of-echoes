import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { TUNING } from 'marrow/core';
import { FLICKER } from '../../scene/flicker';
import { candleLevel, candleLight, createLighting, warmthLevel, withCandlesLit, withRoomWarmed, type HallLighting } from './lighting';
import { HALL_TUNING } from './tuning';

// The light of the hall over time (hall-level requirements 8.2 to 8.5). Times come from the session clock; the durations come
// from HALL_TUNING, never as literals.
const CANDLES = 6;
const RUNS = 300;

describe('the light of the hall (lighting.ts)', () => {
  it('8.1: a new hall has every candle unlit and the room cold', () => {
    const lighting = createLighting(CANDLES);
    expect(lighting.candleLitAt).toHaveLength(CANDLES);
    for (let i = 0; i < CANDLES; i++) expect(candleLevel(lighting, i, 10_000)).toBe(0);
    expect(warmthLevel(lighting, 10_000)).toBe(0);
  });

  it('8.2: a candle that is lit rises over candleEaseMs, never in a jump, and then stays at 1', () => {
    const lighting = withCandlesLit(createLighting(CANDLES), 3, 3, 1000);
    expect(candleLevel(lighting, 0, 1000)).toBe(0);
    expect(candleLevel(lighting, 0, 1000 + HALL_TUNING.candleEaseMs / 2)).toBeCloseTo(0.5, 6);
    expect(candleLevel(lighting, 0, 1000 + HALL_TUNING.candleEaseMs)).toBe(1);
    expect(candleLevel(lighting, 0, 1000 + HALL_TUNING.candleEaseMs * 10)).toBe(1);
    // The ease is at least the steering minimum: no step of the level inside it is larger than the share of that minimum.
    expect(HALL_TUNING.candleEaseMs).toBeGreaterThanOrEqual(TUNING.uiMinLightEaseMs);
    expect(candleLevel(lighting, 3, 1000 + HALL_TUNING.candleEaseMs)).toBe(0);
  });

  it('8.1: the second round lights the other three candles, and the first three keep their time', () => {
    const first = withCandlesLit(createLighting(CANDLES), 3, 3, 1000);
    const second = withCandlesLit(first, 3, 6, 9000);
    expect(second.candleLitAt).toEqual([1000, 1000, 1000, 9000, 9000, 9000]);
    expect(candleLevel(second, 0, 9000)).toBe(1);
    expect(candleLevel(second, 3, 9000)).toBe(0);
  });

  it('8.2: the warmth moves from where it was to the new step over warmthEaseMs, and a new step starts from the current value', () => {
    let lighting = withRoomWarmed(createLighting(CANDLES), 0.5, 1000);
    expect(warmthLevel(lighting, 1000)).toBe(0);
    expect(warmthLevel(lighting, 1000 + HALL_TUNING.warmthEaseMs / 2)).toBeCloseTo(0.25, 6);
    expect(warmthLevel(lighting, 1000 + HALL_TUNING.warmthEaseMs)).toBe(0.5);
    // A second step arriving in the middle of the first starts from where the room is, so there is no jump.
    const middle = 1000 + HALL_TUNING.warmthEaseMs / 2;
    const at = warmthLevel(lighting, middle);
    lighting = withRoomWarmed(lighting, 1, middle);
    expect(warmthLevel(lighting, middle)).toBeCloseTo(at, 9);
    expect(warmthLevel(lighting, middle + HALL_TUNING.warmthEaseMs)).toBe(1);
  });

  it('8.5: a lower or equal warmth is ignored, so the room never cools', () => {
    const warm = withRoomWarmed(createLighting(CANDLES), 1, 1000);
    expect(withRoomWarmed(warm, 0.5, 5000)).toBe(warm);
    expect(withRoomWarmed(warm, 1, 5000)).toBe(warm);
  });

  it('8.4: a lit candle flickers inside 15% either way, and a candle that is not lit gives no light', () => {
    const lighting = withCandlesLit(createLighting(CANDLES), 3, 3, 0);
    const settled = HALL_TUNING.candleEaseMs * 2;
    let low = Infinity;
    let high = -Infinity;
    for (let t = settled; t < settled + FLICKER.cycleMs * 3; t += 50) {
      const light = candleLight(lighting, 0, t, 'full');
      low = Math.min(low, light);
      high = Math.max(high, light);
    }
    expect(low).toBeGreaterThanOrEqual(1 - FLICKER.maxAmplitude);
    expect(high).toBeLessThanOrEqual(1 + FLICKER.maxAmplitude);
    expect(high - low).toBeGreaterThan(0);
    expect(candleLight(lighting, 4, settled, 'full')).toBe(0);
  });

  it('8.3: in Reduced motion a lit candle is steady', () => {
    const lighting = withCandlesLit(createLighting(CANDLES), 3, 3, 0);
    const values = new Set<number>();
    for (let t = HALL_TUNING.candleEaseMs; t < HALL_TUNING.candleEaseMs + FLICKER.cycleMs * 2; t += 100) values.add(candleLight(lighting, 0, t, 'reduced'));
    expect([...values]).toEqual([1]);
  });

  it('8.5: for any candles lit and any warmth steps at later times, no level falls as the clock runs', () => {
    const genStep = fc.record({ gap: fc.integer({ min: 0, max: 4000 }), count: fc.constantFrom(0, 3), warmth: fc.constantFrom(0, 0.5, 1) });
    fc.assert(
      fc.property(fc.array(genStep, { minLength: 1, maxLength: 12 }), (steps) => {
        // The events happen at absolute session times. The clock then runs from 0 past the last event and its ease, and the
        // levels are read every 50 ms after the events up to that time have been applied.
        const events: { at: number; count: number; warmth: number }[] = [];
        let at = 0;
        for (const step of steps) {
          at += step.gap;
          events.push({ at, count: step.count, warmth: step.warmth });
        }
        const end = at + HALL_TUNING.warmthEaseMs * 3;
        let lighting: HallLighting = createLighting(CANDLES);
        let total = 0;
        let next = 0;
        let previousCandles: number[] = Array.from({ length: CANDLES }, () => 0);
        let previousWarmth = 0;
        const problems: string[] = [];
        for (let t = 0; t <= end; t += 50) {
          while (next < events.length && (events[next] as { at: number }).at <= t) {
            const event = events[next] as { at: number; count: number; warmth: number };
            if (event.count > 0 && total < CANDLES) {
              total = Math.min(CANDLES, total + event.count);
              lighting = withCandlesLit(lighting, event.count, total, event.at);
            }
            lighting = withRoomWarmed(lighting, event.warmth, event.at);
            next++;
          }
          const levels = Array.from({ length: CANDLES }, (_, i) => candleLevel(lighting, i, t));
          const warmth = warmthLevel(lighting, t);
          levels.forEach((level, i) => {
            if (level + 1e-9 < (previousCandles[i] as number)) problems.push(`candle ${i} fell from ${previousCandles[i]} to ${level} at ${t}`);
          });
          if (warmth + 1e-9 < previousWarmth) problems.push(`warmth fell from ${previousWarmth} to ${warmth} at ${t}`);
          previousCandles = levels;
          previousWarmth = warmth;
        }
        expect(problems.slice(0, 5)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });
});
