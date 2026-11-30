// The picture of Bloom (bloom-garden design section 8.2; requirements 1.4, 3.8, 4.7, 9.3, 10.5).
import { describe, expect, it } from 'vitest';
import { TUNING, type PointerInput } from 'marrow/core';
import { worldToScreen } from 'world-view';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { activeHitAreas, bloomTargetId, createGarden, stepGarden, type GardenEnv, type GardenFrame, type GardenState } from '../session/stageDriver';
import { SIMULATED_WRISTS, wholeFrameReach } from '../session/wholeFrame';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { colourAt, type Garden } from '../stages/bloom/garden';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import hallJson from '../stages/whisper-hall/content.json';
import { bloomMarkItems, bloomPictureOf, partialLine } from './bloomDecor';
import { theme } from './theme';

const ASPECT = 16 / 9;
const FRAME = { aspect: ASPECT, sceneScale: 1 };
const reach = wholeFrameReach(ASPECT);
const content = { lantern: loadLanternGlade(lanternJson), whisper: loadWhisperGlade(whisperGladeJson), hall: loadWhisperHall(hallJson), bloom: loadBloom(bloomJson) };
const env: GardenEnv = { content, reach: { grids: reach.grids, activeWrists: SIMULATED_WRISTS, mapping: reach.mapping, frame: FRAME } };
const segments = loadSegments(segmentsJson);
const frame = (pointers: PointerInput[] = [], over: Partial<GardenFrame> = {}): GardenFrame => ({
  event: null,
  presenceDt: TUNING.maxClockStepMs,
  sessionDt: TUNING.maxClockStepMs,
  motion: 'full',
  suspension: { paused: false, holdActive: false },
  pointers,
  ...over,
});
const saved: Garden = { strokes: [{ points: [[0.1, 0.5], [0.5, 0.2], [0.9, 0.5]], seed: 7, colour: 'echoViolet' }] };
const bloomIn = (garden?: Garden): GardenState =>
  stepGarden(garden === undefined ? env : { ...env, garden }, createGarden(segments), { ...frame(), event: { kind: 'startAt', stage: 'bloom' } }).state;
const at = (x: number, y: number): PointerInput => ({ wrist: 'right', valid: true, pos: { x, y } });

/** The screen point of garden coordinates in the state's area, at rest. */
function areaPoint(state: GardenState, gx: number, gy: number): { x: number; y: number } {
  if (state.stage?.kind !== 'bloom') throw new Error('not Bloom');
  const { area } = state.stage;
  const s = worldToScreen({ x: area.x + gx * area.w, y: area.y + gy * area.h, ...area.layer }, { travel: 0, head: { x: 0, y: 0 } }, FRAME);
  if (s === null) throw new Error('culled');
  return s;
}

describe('the Bloom picture (ui/bloomDecor.ts)', () => {
  it('is empty outside Bloom', () => {
    expect(bloomPictureOf({ state: createGarden(segments), frame: FRAME, motion: 'full' })).toEqual([]);
  });

  it('1.4, 10.5: the area is a lit patch of ground with a dashed outline', () => {
    const area = bloomPictureOf({ state: bloomIn(), frame: FRAME, motion: 'full' }).find((shape) => shape.key === 'area');
    expect(area?.attributes.fill).toBe(theme.foliageLit);
    expect(area?.attributes['stroke-dasharray']).toBeDefined();
    expect(area?.d.endsWith('Z')).toBe(true);
  });

  it('9.3: a loaded plant is drawn fully grown, and its stem carries the test hooks', () => {
    const shapes = bloomPictureOf({ state: bloomIn(saved), frame: FRAME, motion: 'full' });
    const stem = shapes.find((shape) => shape.attributes['data-testid'] === 'plant');
    expect(stem?.attributes['data-index']).toBe('0');
    expect(stem?.attributes['data-points']).toBe('0.1,0.5 0.5,0.2 0.9,0.5');
    expect(stem?.attributes['data-grow']).toBe('1.0000');
    expect(shapes.some((shape) => shape.key === 'plant-0-petals' && shape.attributes.fill === theme.echoViolet)).toBe(true);
  });

  it('3.8: the open stroke is drawn in the colour its plant will take', () => {
    let state = bloomIn();
    const draw = activeHitAreas(state, FRAME).find((area) => area.targetId === bloomTargetId('draw'));
    if (draw === undefined) throw new Error('no Draw');
    for (let i = 0; i < 80 && state.stage?.kind === 'bloom' && state.stage.rule.mode !== 'drawing'; i++) {
      state = stepGarden(env, state, frame([at(draw.centre.x, draw.centre.y)])).state;
    }
    state = stepGarden(env, state, frame([at(0.02, 0.02)])).state;
    for (const gx of [0.2, 0.3, 0.4]) {
      const p = areaPoint(state, gx, 0.5);
      state = stepGarden(env, state, frame([at(p.x, p.y)])).state;
    }
    const stroke = bloomPictureOf({ state, frame: FRAME, motion: 'full' }).find((shape) => shape.key === 'stroke');
    expect(stroke?.attributes.stroke).toBe(theme[colourAt(0)]);
  });

  it('4.7: a new plant draws as much stem as its growth; in Reduced it is whole and fades in', () => {
    const state = bloomIn(saved);
    if (state.stage?.kind !== 'bloom') throw new Error('not Bloom');
    const young: GardenState = { ...state, stage: { ...state.stage, rule: { ...state.stage.rule, bornAtMs: [0], clockMs: 300 } } };
    const full = bloomPictureOf({ state: young, frame: FRAME, motion: 'full' });
    expect(full.find((s) => s.key === 'plant-0-stem')?.attributes['data-grow']).toBe('0.2500');
    expect(full.some((s) => s.key === 'plant-0-petals')).toBe(false);
    const reduced = bloomPictureOf({ state: young, frame: FRAME, motion: 'reduced' });
    expect(reduced.find((s) => s.key === 'plant-0-stem')?.attributes['data-grow']).toBe('1.0000');
    expect(Number(reduced.find((s) => s.key === 'plant-0-stem')?.attributes.opacity)).toBeCloseTo(0.5, 3);
  });

  it('partialLine keeps the start and cuts by arc length', () => {
    const line = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];
    expect(partialLine(line, 0.25)).toEqual([{ x: 0, y: 0 }, { x: 0.5, y: 0 }]);
    expect(partialLine(line, 1)).toEqual(line);
  });

  it('10.5: each control has its shape mark, at its hit circle', () => {
    const marks = bloomMarkItems(bloomIn(), FRAME);
    expect(marks.map((item) => item.attributes['data-mark'])).toEqual(['draw', 'save']);
  });
});
