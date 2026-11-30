// Each Bloom invariant reports a deliberate violation, and holds on a good case (bloom-garden task 7.1).
import { describe, expect, it } from 'vitest';
import type { Garden, GardenPoint } from '../../stages/bloom/garden';
import { saveRoundTrips, strokeFromOneRun } from './bloomInvariants';

const RUN: GardenPoint[] = [
  [0.1, 0.5],
  [0.2, 0.45],
  [0.3, 0.4],
];

describe('the Bloom invariants of the simulator (dev/simulate/bloomInvariants.ts)', () => {
  it('a stroke from the run that closed holds', () => {
    expect(strokeFromOneRun([RUN[0] as GardenPoint, RUN[2] as GardenPoint], RUN)).toBeNull();
  });

  it('a stroke that bridges a gap, or holds the other wrist, is reported', () => {
    expect(strokeFromOneRun([[0.1, 0.5], [0.9, 0.9]], RUN)).toContain('not drawn by the drawing wrist');
  });

  it('a stroke point outside the area is reported', () => {
    expect(strokeFromOneRun([[1.2, 0.5]], [[1.2, 0.5]])).toContain('outside the drawing area');
  });

  it('a valid garden round-trips; one that cannot be saved is reported', () => {
    const good: Garden = { strokes: [{ points: [[0.1, 0.5], [0.4, 0.2]], seed: 5, colour: 'bloomPink' }] };
    expect(saveRoundTrips(good)).toBeNull();
    const bad: Garden = { strokes: [{ points: [[0.123456, 0.5], [0.4, 0.2]], seed: 5, colour: 'bloomPink' }] };
    expect(saveRoundTrips(bad)).toBe('a saved garden did not load');
  });
});
