// The invariants of Bloom that the simulator checks (bloom-garden requirements 2.3, 3.2, 3.3, 6.6; steering 10.7). Each is a
// pure function of what the run saw: it returns a violation line, or null when the invariant holds. They live in the app, as
// the hall's do, because they name Bloom's data. runSession feeds the lines to the invariant log of marrow/sim.
import { insideGarden, type Garden, type GardenPoint } from '../../stages/bloom/garden';
import { growPlant } from '../../stages/bloom/plant';
import { decodeGarden, encodeGarden } from '../../stages/bloom/saveFormat';

/** A stroke point matches a fed point within this distance: the screen round trip and the 4-decimal rounding. */
const MATCH = 1e-3;

/**
 * A new stroke holds only points that the drawing wrist gave in one run of valid frames, the run that this step closed
 * (Req 2.3, 3.3): no point of another run (across a gap or a close), and none of the other wrist. Every point is in the
 * garden (Req 3.2).
 */
export function strokeFromOneRun(points: readonly GardenPoint[], run: readonly GardenPoint[]): string | null {
  for (const p of points) {
    if (!insideGarden(p)) return `a stroke point ${p[0]},${p[1]} is outside the drawing area`;
    if (!run.some((q) => Math.abs(q[0] - p[0]) <= MATCH && Math.abs(q[1] - p[1]) <= MATCH)) {
      return `a stroke point ${p[0]},${p[1]} was not drawn by the drawing wrist in the run that closed`;
    }
  }
  return null;
}

/** Save, then load, then grow gives the same garden and the same plants (Req 6.6). */
export function saveRoundTrips(garden: Garden): string | null {
  const loaded = decodeGarden(encodeGarden(garden));
  if (loaded === null) return 'a saved garden did not load';
  if (JSON.stringify(loaded) !== JSON.stringify(garden)) return 'a saved garden loaded as another garden';
  const same = garden.strokes.every((s, i) => {
    const back = loaded.strokes[i];
    return back !== undefined && JSON.stringify(growPlant(back.points, back.seed, back.colour)) === JSON.stringify(growPlant(s.points, s.seed, s.colour));
  });
  return same ? null : 'a loaded garden grew other plants';
}
