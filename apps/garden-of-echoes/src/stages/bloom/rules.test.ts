import { describe, expect, it } from 'vitest';
import { nextUnit, seedRng } from 'marrow/challenges';
import type { WristId } from 'marrow/core';
import { COLOUR_CYCLE, insideGarden, type Garden, type GardenPoint } from './garden';
import {
  activeControls,
  createBloom,
  drawingPointOf,
  stepBloom,
  strokeOpen,
  type BloomEvent,
  type BloomInput,
  type BloomState,
  type ControlId,
} from './rules';
import { BLOOM_TUNING } from './tuning';

const DT = 33;
const pick = (control: ControlId, wrist: WristId | null = 'right'): BloomInput['selected'][number] => ({ control, wrist });

/** Runs frames from a state and gathers the events. */
function play(state: BloomState, frames: readonly Partial<BloomInput>[]): { state: BloomState; events: BloomEvent[] } {
  const events: BloomEvent[] = [];
  let s = state;
  for (const frame of frames) {
    const r = stepBloom(s, { selected: [], drawing: null, suspended: false, dtMs: DT, ...frame });
    events.push(...r.events);
    s = r.state;
  }
  return { state: s, events };
}

/** The frames of one stroke: a horizontal line of n points at height y, then the wrist leaves the area. */
const line = (y: number, n = 10): Partial<BloomInput>[] => [
  ...Array.from({ length: n }, (_, i): Partial<BloomInput> => ({ drawing: [0.1 + (0.8 * i) / (n - 1), y] as GardenPoint })),
  { drawing: null },
];

/** A state in drawing mode, drawn by the right wrist. */
const drawing = (garden?: Garden): BloomState => play(createBloom(garden, 5), [{ selected: [pick('draw')] }]).state;

describe('bloom rule (stages/bloom/rules.ts)', () => {
  it('2.1: Draw makes the selecting wrist the drawing wrist', () => {
    const r = play(createBloom(), [{ selected: [pick('draw', 'left')] }]);
    expect(r.state.mode).toBe('drawing');
    expect(r.state.drawingWrist).toBe('left');
    expect(r.events).toEqual([{ kind: 'drawingStarted', wrist: 'left' }]);
    expect(drawingPointOf(r.state, { left: [0.2, 0.2], right: [0.8, 0.8] })).toEqual([0.2, 0.2]);
    expect(drawingPointOf(createBloom(), { left: [0.2, 0.2] })).toBeNull();
  });

  it('2.1: a Draw with no wrist (a key) starts nothing', () => {
    expect(play(createBloom(), [{ selected: [pick('draw', null)] }]).state.mode).toBe('idle');
  });

  it('3.1, 3.2: a stroke opens inside the area and becomes a plant when the wrist leaves it', () => {
    const r = play(drawing(), line(0.5));
    expect(r.state.garden.strokes).toHaveLength(1);
    expect(r.events).toContainEqual({ kind: 'plantGrown', index: 0 });
    expect(r.state.garden.strokes[0]?.points.every(insideGarden)).toBe(true);
    expect(strokeOpen(r.state)).toBe(false);
  });

  it('2.2: Stop ends drawing and closes the stroke', () => {
    const open = play(drawing(), line(0.5).slice(0, 5)).state;
    expect(strokeOpen(open)).toBe(true);
    const r = play(open, [{ selected: [pick('stop')], drawing: [0.6, 0.6] }]);
    expect(r.state.mode).toBe('idle');
    expect(r.state.drawingWrist).toBeNull();
    expect(strokeOpen(r.state)).toBe(false);
    expect(r.state.garden.strokes).toHaveLength(1);
    expect(r.events).toContainEqual({ kind: 'drawingEnded' });
  });

  it('2.4: a control closes the open stroke first', () => {
    const open = play(drawing(), line(0.5).slice(0, 5)).state;
    const r = play(open, [{ selected: [pick('undo')] }]);
    // The stroke closed into a plant, and Undo then took that plant back.
    expect(r.events.map((e) => e.kind)).toEqual(['plantGrown', 'undone']);
    expect(r.state.garden.strokes).toHaveLength(0);
    expect(r.state.mode).toBe('drawing');
  });

  it('2.5: a suspension ends drawing mode', () => {
    const open = play(drawing(), line(0.5).slice(0, 5)).state;
    const r = play(open, [{ suspended: true, drawing: [0.7, 0.5] }]);
    expect(r.state.mode).toBe('idle');
    expect(strokeOpen(r.state)).toBe(false);
    expect(r.state.garden.strokes).toHaveLength(1);
  });

  it('5.1: at 20 strokes drawing ends, Draw is inactive, and the garden says it is full', () => {
    let s = drawing();
    const events: BloomEvent[] = [];
    for (let i = 0; i < BLOOM_TUNING.maxStrokes; i++) {
      const r = play(s, line(0.05 + i * 0.045));
      events.push(...r.events);
      s = r.state;
    }
    expect(s.garden.strokes).toHaveLength(BLOOM_TUNING.maxStrokes);
    expect(s.mode).toBe('idle');
    expect(events).toContainEqual({ kind: 'full' });
    expect(activeControls(s)).not.toContain('draw');
    expect(play(s, [{ selected: [pick('draw')] }]).state.mode).toBe('idle');
  });

  it('5.4: undo removes the last plant and steps the colour back', () => {
    const two = play(drawing(), [...line(0.3), ...line(0.6)]).state;
    expect(two.garden.strokes.map((s) => s.colour)).toEqual([COLOUR_CYCLE[0], COLOUR_CYCLE[1]]);
    const undone = play(two, [{ selected: [pick('undo')] }]).state;
    expect(undone.garden.strokes).toHaveLength(1);
    expect(undone.bornAtMs).toHaveLength(1);
    const again = play(undone, line(0.8)).state;
    expect(again.garden.strokes[1]?.colour).toBe(COLOUR_CYCLE[1]);
    expect(activeControls(createBloom())).not.toContain('undo');
  });

  it('5.5: Keep it changes nothing, Clear it empties the garden', () => {
    const one = play(drawing(), line(0.5)).state;
    const asking = play(one, [{ selected: [pick('reset')] }]).state;
    expect(asking.mode).toBe('confirmReset');
    expect(activeControls(asking)).toEqual(['resetKeep', 'resetClear']);
    // While the question is open, nothing is drawn.
    expect(strokeOpen(play(asking, [{ drawing: [0.5, 0.5] }]).state)).toBe(false);
    const kept = play(asking, [{ selected: [pick('resetKeep')] }]).state;
    expect(kept.garden).toEqual(one.garden);
    expect(kept.mode).toBe('drawing');
    expect(kept.drawingWrist).toBe('right');
    const cleared = play(asking, [{ selected: [pick('resetClear')] }]);
    expect(cleared.state.garden.strokes).toEqual([]);
    expect(cleared.state.bornAtMs).toEqual([]);
    expect(cleared.state.mode).toBe('idle');
    expect(cleared.events).toContainEqual({ kind: 'gardenCleared' });
  });

  it('3.7: a stroke that simplifies to one point grows nothing', () => {
    const r = play(drawing(), [{ drawing: [0.5, 0.5] }, { drawing: [0.50001, 0.5] }, { drawing: null }]);
    expect(r.state.garden.strokes).toEqual([]);
    expect(r.events).toContainEqual({ kind: 'strokeDropped' });
  });

  it('4.5: seeds come from the stage generator, in order', () => {
    const r = play(drawing(), [...line(0.3), ...line(0.6)]);
    const first = nextUnit(seedRng(5));
    const second = nextUnit(first.rng);
    expect(r.state.garden.strokes.map((s) => s.seed)).toEqual([Math.floor(first.value * 2 ** 32), Math.floor(second.value * 2 ** 32)]);
  });

  it('4.7: growth time is the stage time when the stroke closed, and it stops while suspended', () => {
    const loaded = createBloom({ strokes: [{ points: [[0.1, 0.1], [0.4, 0.4]], seed: 1, colour: 'bloomPink' }] });
    expect(loaded.bornAtMs).toEqual([null]);
    const r = play(drawing(), line(0.5, 4));
    expect(r.state.bornAtMs).toEqual([r.state.clockMs - DT]);
    const paused = play(r.state, [{ suspended: true, dtMs: 500 }]).state;
    expect(paused.clockMs).toBe(r.state.clockMs);
  });

  it('Save emits saveRequested and changes nothing else', () => {
    const one = play(drawing(), line(0.5)).state;
    const r = stepBloom(one, { selected: [pick('save')], drawing: null, suspended: false, dtMs: 0 });
    expect(r.events).toEqual([{ kind: 'saveRequested' }]);
    expect(r.state.garden).toEqual(one.garden);
    expect(r.state.mode).toBe('drawing');
  });

  it('10.2: the keyboard line adds a seeded plant inside the area, in drawing mode only', () => {
    const r = play(drawing(), [{ keyLine: true }]);
    expect(r.state.garden.strokes).toHaveLength(1);
    expect(r.state.garden.strokes[0]?.points.every(insideGarden)).toBe(true);
    expect(play(drawing(), [{ keyLine: true }]).state.garden).toEqual(r.state.garden);
    expect(play(createBloom(), [{ keyLine: true }]).state.garden.strokes).toEqual([]);
  });
});
