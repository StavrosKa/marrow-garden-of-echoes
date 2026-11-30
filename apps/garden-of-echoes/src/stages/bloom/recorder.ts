// The open stroke (bloom-garden design section 3.1; requirements 3.1 to 3.3, 3.6, 5.3; steering 10.7). Pure.
//
// Each frame the driver gives the drawing wrist's garden point, or null when that wrist is invalid, outside the area, or
// not drawing. A null point, or `close`, closes the open stroke. A point after a close always opens a new stroke, so a
// stroke never bridges a gap: the recorder keeps nothing from before a close.
import type { GardenPoint } from './garden';
import { BLOOM_TUNING, type BloomTuning } from './tuning';

export interface Recorder {
  /** The points of the open stroke, raw (not simplified, not quantised), or null when no stroke is open. */
  readonly open: readonly GardenPoint[] | null;
}

export interface RecorderInput {
  /** The drawing wrist's point in garden coordinates this frame, or null. */
  readonly inside: GardenPoint | null;
  /** Drawing mode ended, a control was selected, or a suspension flag is set. */
  readonly close: boolean;
}

export interface RecorderStep {
  readonly rec: Recorder;
  /** The raw points of the stroke that closed in this step, or null. */
  readonly closed: readonly GardenPoint[] | null;
}

export const IDLE_RECORDER: Recorder = Object.freeze({ open: null });

const distance = (a: GardenPoint, b: GardenPoint): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** One frame of the recorder. */
export function stepRecorder(
  rec: Recorder,
  input: RecorderInput,
  tuning: Pick<BloomTuning, 'minPointDistance' | 'maxRawPoints'> = BLOOM_TUNING,
): RecorderStep {
  const open = rec.open;
  if (input.close || input.inside === null) {
    return { rec: IDLE_RECORDER, closed: open };
  }
  const point = input.inside;
  if (open === null) return { rec: { open: [point] }, closed: null };
  const last = open[open.length - 1];
  if (last !== undefined && distance(last, point) < tuning.minPointDistance) return { rec, closed: null };
  const grown = [...open, point];
  // The raw cap keeps memory bounded (Req 5.3): the stroke closes with the point that reached it.
  if (grown.length >= tuning.maxRawPoints) return { rec: IDLE_RECORDER, closed: grown };
  return { rec: { open: grown }, closed: null };
}
