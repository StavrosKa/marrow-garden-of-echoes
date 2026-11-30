// Stroke simplification (bloom-garden design section 3.2; requirements 3.7, 5.2). Pure.
//
// Ramer-Douglas-Peucker with tolerance simplifyEpsilon. When the result still has more than maxPoints, the tolerance doubles
// and the stroke is simplified again. RDP always keeps the first and last points, and a tolerance larger than the stroke's
// size keeps only them, so the loop ends. The result is quantised (garden.ts), so a saved stroke loads as the same numbers.
import { quantisePoints, type GardenPoint } from './garden';
import { BLOOM_TUNING, type BloomTuning } from './tuning';

/** The distance from p to the segment a-b. */
function segmentDistance(p: GardenPoint, a: GardenPoint, b: GardenPoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.min(Math.max(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq, 0), 1);
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** RDP over the points, with an explicit stack so a long stroke cannot overflow the call stack. */
export function rdp(points: readonly GardenPoint[], epsilon: number): GardenPoint[] {
  const n = points.length;
  if (n <= 2) return [...points];
  const keep = new Array<boolean>(n).fill(false);
  keep[0] = true;
  keep[n - 1] = true;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop() as [number, number];
    const a = points[start] as GardenPoint;
    const b = points[end] as GardenPoint;
    let worst = -1;
    let worstIndex = -1;
    for (let i = start + 1; i < end; i++) {
      const d = segmentDistance(points[i] as GardenPoint, a, b);
      if (d > worst) {
        worst = d;
        worstIndex = i;
      }
    }
    if (worstIndex >= 0 && worst > epsilon) {
      keep[worstIndex] = true;
      stack.push([start, worstIndex], [worstIndex, end]);
    }
  }
  return points.filter((_, i) => keep[i] === true);
}

/**
 * The stroke as it is kept: simplified to at most maxPoints, quantised, without consecutive duplicates. Null when fewer than
 * 2 points are left, so the stroke grows nothing (Req 3.7).
 */
export function simplifyStroke(
  points: readonly GardenPoint[],
  tuning: Pick<BloomTuning, 'simplifyEpsilon' | 'maxPoints'> = BLOOM_TUNING,
): GardenPoint[] | null {
  let epsilon = tuning.simplifyEpsilon;
  let out = quantisePoints(rdp(points, epsilon));
  while (out.length > tuning.maxPoints) {
    epsilon *= 2;
    out = quantisePoints(rdp(points, epsilon));
  }
  return out.length >= 2 ? out : null;
}
