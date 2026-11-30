import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { WristId } from 'marrow/core';
import type { GardenPoint } from './garden';
import { createBloom, drawingPointOf, stepBloom, strokeOpen, type BloomSelection, type BloomState, type ControlId } from './rules';
import { BLOOM_TUNING } from './tuning';

// Requirements 2.3, 5.1 and 7.6. Generated frames mix control selections by either wrist, both wrists moving, suspensions
// and deltas. The two wrists move in separate halves of the garden (right x <= 0.45, left x >= 0.55), so every stroke point
// shows which wrist drew it. Problems are collected and checked once per run, as in the other property files.
const RUNS = 300;
const RIGHT_MAX_X = 0.45;
const LEFT_MIN_X = 0.55;

const genWrist = fc.constantFrom<WristId>('left', 'right');
const genControl = fc.constantFrom<ControlId>('draw', 'draw', 'draw', 'stop', 'undo', 'reset', 'save', 'resetKeep', 'resetClear');
const genSelection: fc.Arbitrary<BloomSelection> = fc.record({ control: genControl, wrist: fc.option(genWrist, { nil: null }) });
const genY = fc.double({ min: 0, max: 1, noNaN: true });
const genRightPoint = fc.option(fc.tuple(fc.double({ min: 0, max: RIGHT_MAX_X, noNaN: true }), genY), { nil: null, freq: 4 });
const genLeftPoint = fc.option(fc.tuple(fc.double({ min: LEFT_MIN_X, max: 1, noNaN: true }), genY), { nil: null, freq: 4 });

interface Frame {
  readonly selected: readonly BloomSelection[];
  readonly right: GardenPoint | null;
  readonly left: GardenPoint | null;
  readonly suspended: boolean;
  readonly dtMs: number;
}
const genFrame: fc.Arbitrary<Frame> = fc.record({
  selected: fc.oneof({ weight: 9, arbitrary: fc.constant([]) }, { weight: 1, arbitrary: fc.array(genSelection, { maxLength: 2 }) }),
  right: genRightPoint,
  left: genLeftPoint,
  suspended: fc.oneof({ weight: 9, arbitrary: fc.constant(false) }, { weight: 1, arbitrary: fc.constant(true) }),
  dtMs: fc.integer({ min: 0, max: 100 }),
});
const genFrames = fc.array(genFrame, { minLength: 1, maxLength: 500 });
/** Small limits now and then, so the full garden is reached often. */
const genTuning = fc.constantFrom(BLOOM_TUNING, { ...BLOOM_TUNING, maxStrokes: 3 }, { ...BLOOM_TUNING, maxRawPoints: 4 });

const sideOf = (point: GardenPoint): WristId | null => (point[0] <= RIGHT_MAX_X ? 'right' : point[0] >= LEFT_MIN_X ? 'left' : null);

describe('bloom rule properties (stages/bloom/rules.ts)', () => {
  it('2.3: with two arbitrary wrists, every stroke point comes from the drawing wrist', () => {
    fc.assert(
      fc.property(genFrames, genTuning, (frames, tuning) => {
        const problems: string[] = [];
        let s: BloomState = createBloom();
        frames.forEach((frame, i) => {
          const wrist = s.drawingWrist;
          const drawing = drawingPointOf(s, { right: frame.right, left: frame.left });
          const r = stepBloom(s, { selected: frame.selected, drawing, suspended: frame.suspended, dtMs: frame.dtMs }, tuning);
          for (const e of r.events) {
            if (e.kind !== 'plantGrown') continue;
            const stroke = r.state.garden.strokes[e.index];
            // An Undo or a Clear later in the same frame may have taken the plant back.
            const takenBack = r.events.some((later) => later.kind === 'undone' || later.kind === 'gardenCleared');
            if (stroke === undefined) {
              if (!takenBack) problems.push(`step ${i}: plant ${e.index} is missing`);
              continue;
            }
            const sides = new Set(stroke.points.map(sideOf));
            // A stroke closed by a selection in this frame was drawn by the wrist that drew before the frame.
            if (sides.size !== 1 || !sides.has(wrist)) problems.push(`step ${i}: stroke by ${wrist} has points of ${[...sides].join(',')}`);
          }
          s = r.state;
        });
        expect(problems).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('7.6: no stroke is open while suspended, and stage time does not move', () => {
    fc.assert(
      fc.property(genFrames, genTuning, (frames, tuning) => {
        const problems: string[] = [];
        let s: BloomState = createBloom();
        frames.forEach((frame, i) => {
          const drawing = drawingPointOf(s, { right: frame.right, left: frame.left });
          const r = stepBloom(s, { selected: frame.selected, drawing, suspended: frame.suspended, dtMs: frame.dtMs }, tuning);
          if (frame.suspended) {
            if (strokeOpen(r.state)) problems.push(`step ${i}: a stroke is open while suspended`);
            if (r.state.mode === 'drawing') problems.push(`step ${i}: drawing mode while suspended`);
            if (r.state.clockMs !== s.clockMs) problems.push(`step ${i}: stage time moved while suspended`);
          }
          s = r.state;
        });
        expect(problems).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });

  it('5.1: the garden never holds more than maxStrokes, and every stroke has its birth time', () => {
    fc.assert(
      fc.property(genFrames, genTuning, (frames, tuning) => {
        const problems: string[] = [];
        let s: BloomState = createBloom();
        frames.forEach((frame, i) => {
          const drawing = drawingPointOf(s, { right: frame.right, left: frame.left });
          s = stepBloom(s, { selected: frame.selected, drawing, suspended: frame.suspended, dtMs: frame.dtMs }, tuning).state;
          if (s.garden.strokes.length > tuning.maxStrokes) problems.push(`step ${i}: ${s.garden.strokes.length} strokes`);
          if (s.bornAtMs.length !== s.garden.strokes.length) problems.push(`step ${i}: birth times do not match the strokes`);
          if (s.mode === 'drawing' && s.garden.strokes.length >= tuning.maxStrokes) problems.push(`step ${i}: drawing in a full garden`);
        });
        expect(problems).toEqual([]);
      }),
      { numRuns: RUNS },
    );
  });
});
