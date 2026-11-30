// Bloom in the stage driver (bloom-garden design sections 7.2 to 7.4; requirements 1.5 to 1.8, 2, 3.1, 3.4, 3.5, 7).
import { describe, expect, it } from 'vitest';
import { createGrid, TUNING, type PointerInput, type Vec2 } from 'marrow/core';
import { parallaxMargin, targetScreen, TUNING as WORLD_TUNING, worldToScreen } from 'world-view';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { areaScreen } from '../stages/bloom/placement';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import whisperHallJson from '../stages/whisper-hall/content.json';
import {
  activeHitAreas,
  bloomTargetId,
  createGarden,
  instructionKeyOf,
  stepGarden,
  viewOf,
  type GardenEffect,
  type GardenEnv,
  type GardenFrame,
  type GardenState,
} from './stageDriver';
import { SIMULATED_WRISTS, wholeFrameReach } from './wholeFrame';

const ASPECT = 16 / 9;
const FRAME_MS = TUNING.maxClockStepMs;
const reach = wholeFrameReach(ASPECT);
const content = {
  lantern: loadLanternGlade(lanternJson),
  whisper: loadWhisperGlade(whisperGladeJson),
  hall: loadWhisperHall(whisperHallJson),
  bloom: loadBloom(bloomJson),
};
const env: GardenEnv = {
  content,
  reach: { grids: reach.grids, activeWrists: SIMULATED_WRISTS, mapping: reach.mapping, frame: { aspect: ASPECT, sceneScale: 1 } },
};
const segments = loadSegments(segmentsJson);
const NO_SUSPENSION = { paused: false, holdActive: false } as const;

const frame = (over: Partial<GardenFrame> = {}): GardenFrame => ({
  event: null,
  presenceDt: FRAME_MS,
  sessionDt: FRAME_MS,
  motion: 'full',
  suspension: NO_SUSPENSION,
  pointers: [],
  ...over,
});
const at = (pos: Vec2, wrist: 'left' | 'right' = 'right'): PointerInput => ({ wrist, valid: true, pos });

const bloomIn = (e: GardenEnv = env): GardenState => stepGarden(e, createGarden(segments), frame({ event: { kind: 'startAt', stage: 'bloom' } })).state;

/** The stage of a state, which must be Bloom. */
function bloomOf(state: GardenState) {
  const stage = state.stage;
  if (stage === null || stage.kind !== 'bloom') throw new Error('not in Bloom');
  return stage;
}

/** The centre of an active control's hit area, or null when it is not active. */
function centreOf(state: GardenState, control: Parameters<typeof bloomTargetId>[0]): Vec2 | null {
  return activeHitAreas(state, env.reach.frame).find((area) => area.targetId === bloomTargetId(control))?.centre ?? null;
}

/** Runs frames with the same pointers until `done` or a bound, and gathers the effects. */
function run(state: GardenState, pointers: readonly PointerInput[], done: (s: GardenState) => boolean, bound = 200) {
  const effects: GardenEffect[] = [];
  let s = state;
  for (let i = 0; i < bound && !done(s); i++) {
    const step = stepGarden(env, s, frame({ pointers }));
    effects.push(...step.effects);
    s = step.state;
  }
  return { state: s, effects };
}

/** The screen point at garden coordinates (gx, gy) of the area, at rest. */
function areaPoint(state: GardenState, gx: number, gy: number): Vec2 {
  const stage = bloomOf(state);
  const { area } = stage;
  const screen = worldToScreen({ x: area.x + gx * area.w, y: area.y + gy * area.h, ...area.layer }, viewOf(state.session), env.reach.frame);
  if (screen === null) throw new Error('area culled');
  return screen;
}

/** Selects Draw with the right wrist, then moves the hand off every control. */
function drawing(state: GardenState): GardenState {
  const draw = centreOf(state, 'draw');
  if (draw === null) throw new Error('Draw is not active');
  const armed = run(state, [at(draw)], (s) => bloomOf(s).rule.mode === 'drawing').state;
  return stepGarden(env, armed, frame({ pointers: [at({ x: 0.02, y: 0.02 })] })).state;
}

describe('Bloom in the stage driver', () => {
  it('1.5: the largest area is chosen with whole-frame reach, and the four controls keep clear of it at every head offset', () => {
    const state = bloomIn();
    const stage = bloomOf(state);
    expect({ x: stage.area.x, y: stage.area.y, w: stage.area.w, h: stage.area.h }).toEqual(content.bloom.areas[0]);
    const rect = areaScreen(stage.area, viewOf(state.session), env.reach.frame);
    if (rect === null) throw new Error('area culled');
    const m = parallaxMargin(1, ASPECT);
    for (const point of Object.values(stage.controls)) {
      const hit = targetScreen(point, state.placed?.snapshot.radius ?? 0, viewOf(state.session), env.reach.frame, WORLD_TUNING);
      if (hit === null) throw new Error('control culled');
      const c = hit.position;
      const radius = hit.radius;
      const dx = Math.max(rect.x - c.x, 0, c.x - (rect.x + rect.w));
      const dy = Math.max(rect.y - c.y, 0, c.y - (rect.y + rect.h));
      expect(Math.hypot(dx, dy)).toBeGreaterThan(radius + 2 * m);
    }
    expect(new Set(Object.values(stage.controls)).size).toBe(4);
  });

  it('1.6: with no reach at all, Bloom shows the no-slot screen', () => {
    const empty: GardenEnv = { ...env, reach: { ...env.reach, grids: { right: createGrid(TUNING) } } };
    const step = stepGarden(empty, createGarden(segments), frame({ event: { kind: 'startAt', stage: 'bloom' } }));
    expect(step.effects).toContainEqual({ kind: 'noSlot' });
    expect(step.state.stage).toBeNull();
  });

  it('1.7, 1.8: in idle only Draw and Save are active, and no control is active while the session travels', () => {
    const state = bloomIn();
    expect(activeHitAreas(state, env.reach.frame).map((area) => area.targetId)).toEqual([bloomTargetId('draw'), bloomTargetId('save')]);
    expect(instructionKeyOf(state)).toBe('bloom.idle');
    const travelling = { ...state, session: { ...state.session, phase: 'TRAVELLING' as const } };
    expect(activeHitAreas(travelling, env.reach.frame)).toEqual([]);
  });

  it('2.1: a dwell on Draw starts drawing with that wrist, and Stop in the same place waits until the hand has left', () => {
    const state = bloomIn();
    const draw = centreOf(state, 'draw');
    if (draw === null) throw new Error('Draw is not active');
    const armed = run(state, [at(draw, 'left')], (s) => bloomOf(s).rule.mode === 'drawing').state;
    expect(bloomOf(armed).rule.drawingWrist).toBe('left');
    expect(instructionKeyOf(armed)).toBe('bloom.drawing');
    // The hand stays: Stop is not active, so a long stay does not end drawing.
    const stayed = run(armed, [at(draw, 'left')], () => false, 120).state;
    expect(bloomOf(stayed).rule.mode).toBe('drawing');
    expect(centreOf(stayed, 'stop')).toBeNull();
    const left = stepGarden(env, stayed, frame({ pointers: [at({ x: 0.02, y: 0.02 }, 'left')] })).state;
    expect(centreOf(left, 'stop')).not.toBeNull();
  });

  it('2.3, 3.1, 3.4: the drawing wrist draws a plant inside the area; the other wrist adds nothing', () => {
    let state = drawing(bloomIn());
    for (let i = 0; i <= 10; i++) {
      const pointers = [at(areaPoint(state, 0.1 + i * 0.08, 0.5)), at(areaPoint(state, 0.5, 0.1 + i * 0.08), 'left')];
      state = stepGarden(env, state, frame({ pointers })).state;
    }
    const closed = stepGarden(env, state, frame({ pointers: [at({ x: 0.02, y: 0.02 })] }));
    const strokes = bloomOf(closed.state).rule.garden.strokes;
    expect(strokes).toHaveLength(1);
    expect(closed.effects).toContainEqual({ kind: 'bloom', event: { kind: 'plantGrown', index: 0 } });
    // A horizontal line at the middle height: every point is the right wrist's, none the left wrist's vertical line.
    for (const [x, y] of strokes[0]?.points ?? []) {
      expect(y).toBeCloseTo(0.5, 2);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
    }
  });

  it('3.5: the interaction head is held while a stroke is open, and eases back after it closes', () => {
    let state = drawing(bloomIn());
    const head0 = { x: 0, y: 0 };
    state = stepGarden(env, state, frame({ pointers: [at(areaPoint(state, 0.2, 0.5))], head: head0 })).state;
    expect(state.view.held).toEqual(head0);
    const moved = { x: 0.4, y: 0 };
    state = stepGarden(env, state, frame({ pointers: [at(areaPoint(state, 0.3, 0.5))], head: moved })).state;
    expect(state.view.interaction).toEqual(head0);
    expect(state.view.live).toEqual(moved);
    state = stepGarden(env, state, frame({ pointers: [at({ x: 0.02, y: 0.02 })], head: moved })).state;
    expect(state.view.held).toBeNull();
    expect(state.view.ease).not.toBeNull();
  });

  it('2.5: a pause ends drawing mode and closes the stroke', () => {
    let state = drawing(bloomIn());
    for (let i = 0; i < 4; i++) state = stepGarden(env, state, frame({ pointers: [at(areaPoint(state, 0.2 + i * 0.1, 0.4))] })).state;
    const paused = stepGarden(env, state, frame({ suspension: { paused: true, holdActive: false }, sessionDt: 0, presenceDt: 0 })).state;
    expect(bloomOf(paused).rule.mode).toBe('idle');
    expect(bloomOf(paused).rule.recorder.open).toBeNull();
    expect(bloomOf(paused).rule.garden.strokes).toHaveLength(1);
  });

  it('2.2, 5.4: after Draw and Stop, Draw can be selected again, and Undo twice in a row (each control is a new period)', () => {
    // Two plants, drawn in one drawing mode.
    let state = drawing(bloomIn());
    for (const y of [0.3, 0.6]) {
      for (let i = 0; i <= 6; i++) state = stepGarden(env, state, frame({ pointers: [at(areaPoint(state, 0.15 + i * 0.1, y))] })).state;
      state = stepGarden(env, state, frame({ pointers: [at({ x: 0.02, y: 0.02 })] })).state;
    }
    expect(bloomOf(state).rule.garden.strokes).toHaveLength(2);
    const away = [at({ x: 0.02, y: 0.02 })];
    for (let n = 2; n > 0; n--) {
      const undo = centreOf(state, 'undo');
      if (undo === null) throw new Error('Undo is not active');
      state = run(state, [at(undo)], (s) => bloomOf(s).rule.garden.strokes.length < n).state;
      expect(bloomOf(state).rule.garden.strokes).toHaveLength(n - 1);
      state = stepGarden(env, state, frame({ pointers: away })).state;
    }
    state = stepGarden(env, state, frame({ keyControls: ['stop'] })).state;
    expect(bloomOf(state).rule.mode).toBe('idle');
    // The hand is seen outside Draw once it is back (the dwell's re-entry rule, marrow Req 17.12), then holds it again.
    state = stepGarden(env, state, frame({ pointers: away })).state;
    const again = drawing(state);
    expect(bloomOf(again).rule.mode).toBe('drawing');
  });

  it('2.7: Stop by key acts at once', () => {
    const state = drawing(bloomIn());
    const stopped = stepGarden(env, state, frame({ keyControls: ['stop'] })).state;
    expect(bloomOf(stopped).rule.mode).toBe('idle');
  });

  it('7.2, 7.3: Save asks the UI to save; the gardenSaved it sends moves the session to SAVED, and the garden stays open', () => {
    const state = bloomIn();
    const save = centreOf(state, 'save');
    if (save === null) throw new Error('Save is not active');
    const selected = run(state, [at(save)], () => false, 120);
    expect(selected.effects).toContainEqual({ kind: 'bloom', event: { kind: 'saveRequested' } });
    // The driver does no I/O: without the UI's gardenSaved the session stays in BLOOM.
    expect(selected.state.session.phase).toBe('BLOOM');
    const saved = stepGarden(env, selected.state, frame({ event: { kind: 'gardenSaved' } })).state;
    expect(saved.session.phase).toBe('SAVED');
    expect(saved.stage?.kind).toBe('bloom');
    const away = stepGarden(env, saved, frame({ pointers: [at({ x: 0.02, y: 0.02 })] })).state;
    expect(centreOf(away, 'draw')).not.toBeNull();
  });

  it('8.3: a saved garden in the environment is in Bloom when it starts', () => {
    const garden = { strokes: [{ points: [[0.1, 0.1], [0.5, 0.5]] as [number, number][], seed: 3, colour: 'bloomPink' as const }] };
    const state = bloomIn({ ...env, garden });
    expect(bloomOf(state).rule.garden).toEqual(garden);
    expect(bloomOf(state).rule.bornAtMs).toEqual([null]);
  });

  it('the Bloom layer is the interaction layer of the placement (its factor is interactionFactor)', () => {
    expect(bloomOf(bloomIn()).area.layer.factor).toBe(WORLD_TUNING.interactionFactor);
  });
});
