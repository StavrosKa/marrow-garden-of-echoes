import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { GardenPoint } from './garden';
import { IDLE_RECORDER, stepRecorder, type Recorder } from './recorder';
import { BLOOM_TUNING } from './tuning';

// Requirement 3.3 and steering 10.7: a stroke never connects across a tracking gap. Generated frames are points, gaps
// (the drawing wrist invalid or outside the area) and closes. Each run of point frames between two gaps or closes gets a
// number. Every stroke the recorder gives back must hold points of one run only, in frame order.
const RUNS = 300;

type Frame = { readonly kind: 'point'; readonly x: number; readonly y: number } | { readonly kind: 'gap' } | { readonly kind: 'close' };

const genUnit = fc.double({ min: 0, max: 1, noNaN: true });
const genFrame: fc.Arbitrary<Frame> = fc.oneof(
  { weight: 8, arbitrary: fc.record({ kind: fc.constant('point' as const), x: genUnit, y: genUnit }) },
  { weight: 1, arbitrary: fc.constant<Frame>({ kind: 'gap' }) },
  { weight: 1, arbitrary: fc.constant<Frame>({ kind: 'close' }) },
);
const genFrames = fc.array(genFrame, { minLength: 1, maxLength: 600 });
const genTuning = fc.record({
  minPointDistance: fc.constantFrom(BLOOM_TUNING.minPointDistance, 0.0001, 0.05),
  maxRawPoints: fc.constantFrom(BLOOM_TUNING.maxRawPoints, 2, 7),
});

interface Tagged {
  readonly run: number;
  readonly frame: number;
}

/** Runs the frames and returns every stroke, closed or still open at the end, with the tag of each point. */
function strokesOf(frames: readonly Frame[], tuning: { minPointDistance: number; maxRawPoints: number }): Tagged[][] {
  const tags = new Map<GardenPoint, Tagged>();
  const strokes: Tagged[][] = [];
  const keep = (points: readonly GardenPoint[] | null): void => {
    if (points !== null) strokes.push(points.map((p) => tags.get(p) ?? { run: -1, frame: -1 }));
  };
  let rec: Recorder = IDLE_RECORDER;
  let run = 0;
  frames.forEach((frame, index) => {
    if (frame.kind !== 'point') run += 1;
    let inside: GardenPoint | null = null;
    if (frame.kind === 'point') {
      inside = [frame.x, frame.y];
      tags.set(inside, { run, frame: index });
    }
    const step = stepRecorder(rec, { inside, close: frame.kind === 'close' }, tuning);
    rec = step.rec;
    keep(step.closed);
  });
  keep(rec.open);
  return strokes;
}

describe('stroke recorder properties (stages/bloom/recorder.ts)', () => {
  it('3.3: no stroke spans a gap or a close, and points stay in frame order', () => {
    fc.assert(
      fc.property(genFrames, genTuning, (frames, tuning) => {
        for (const stroke of strokesOf(frames, tuning)) {
          expect(stroke.length).toBeGreaterThan(0);
          const first = stroke[0] as Tagged;
          for (let i = 0; i < stroke.length; i++) {
            const tag = stroke[i] as Tagged;
            expect(tag.run).toBe(first.run);
            expect(tag.run).toBeGreaterThanOrEqual(0);
            if (i > 0) expect(tag.frame).toBeGreaterThan((stroke[i - 1] as Tagged).frame);
          }
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('5.3: an open stroke never holds more than maxRawPoints', () => {
    fc.assert(
      fc.property(genFrames, genTuning, (frames, tuning) => {
        for (const stroke of strokesOf(frames, tuning)) expect(stroke.length).toBeLessThanOrEqual(tuning.maxRawPoints);
      }),
      { numRuns: RUNS },
    );
  });

  it('3.6: consecutive points of a stroke are at least minPointDistance apart', () => {
    fc.assert(
      fc.property(genFrames, genTuning, (frames, tuning) => {
        let rec: Recorder = IDLE_RECORDER;
        const check = (points: readonly GardenPoint[] | null): void => {
          if (points === null) return;
          for (let i = 1; i < points.length; i++) {
            const a = points[i - 1] as GardenPoint;
            const b = points[i] as GardenPoint;
            expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(tuning.minPointDistance);
          }
        };
        for (const frame of frames) {
          const inside: GardenPoint | null = frame.kind === 'point' ? [frame.x, frame.y] : null;
          const step = stepRecorder(rec, { inside, close: frame.kind === 'close' }, tuning);
          rec = step.rec;
          check(step.closed);
        }
        check(rec.open);
      }),
      { numRuns: RUNS },
    );
  });
});

describe('stroke recorder examples (stages/bloom/recorder.ts)', () => {
  it('opens on the first point, closes on a gap, and opens a new stroke after it', () => {
    const a: GardenPoint = [0.1, 0.1];
    const b: GardenPoint = [0.2, 0.2];
    const c: GardenPoint = [0.6, 0.6];
    let step = stepRecorder(IDLE_RECORDER, { inside: a, close: false });
    step = stepRecorder(step.rec, { inside: b, close: false });
    expect(step.rec.open).toEqual([a, b]);
    step = stepRecorder(step.rec, { inside: null, close: false });
    expect(step.closed).toEqual([a, b]);
    expect(step.rec.open).toBeNull();
    step = stepRecorder(step.rec, { inside: c, close: false });
    expect(step.rec.open).toEqual([c]);
  });

  it('a close with a point in the same frame closes and does not open', () => {
    const opened = stepRecorder(IDLE_RECORDER, { inside: [0.3, 0.3], close: false });
    const step = stepRecorder(opened.rec, { inside: [0.4, 0.4], close: true });
    expect(step.closed).toEqual([[0.3, 0.3]]);
    expect(step.rec.open).toBeNull();
  });
});
