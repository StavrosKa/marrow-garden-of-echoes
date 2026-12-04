// The hall's layer table and backdrop (hall-level requirements 2.3, 3.1, 3.5, 3.6, 3.7, 10.3). The table passes the same
// world-view checks as the forest for every segment, the foreground stays out of the middle of the frame, every layer is drawn
// larger than the frame (overscan), and the backdrop switches inside at the arrival of the door and out at the arrival of Bloom.
import { TUNING } from 'marrow/core';
import type { MotionLevel } from 'marrow/core';
import { checkDepthScaling, resolveLayerTable, TUNING as WORLD_TUNING, validateLayerTable, type SegmentSpec } from 'world-view';
import { imageRect } from 'world-view/pixi';
import { describe, expect, it } from 'vitest';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { createSession, stepSession, type SessionState } from '../session/machine';
import hallContent from '../stages/whisper-hall/content.json';
import { HALL_BANDS, HALL_LAYERS } from './hallLayers';
import { backdropOf, bandsOf, DOOR_ZOOM, sceneLayersOf, type Backdrop } from './sceneSetup';
import { SPRITE_NAMES } from './spriteSlot';

const segments = loadSegments(segmentsJson);
const ASPECT = 16 / 9;

describe('the hall layer table (hallLayers.ts)', () => {
  it('3.1: the table is valid, and it passes the depth scaling of journey B and of both doors', () => {
    expect(validateLayerTable(HALL_LAYERS)).toEqual([]);
    const layers = resolveLayerTable(HALL_LAYERS, WORLD_TUNING);
    for (const journey of ['journeyA', 'journeyB', 'doorHall', 'doorGarden'] as const) {
      const spec: SegmentSpec = { id: journey, kind: journey.startsWith('door') ? 'door' : 'journey', ...segments[journey] };
      expect(checkDepthScaling(layers, spec, WORLD_TUNING)).toEqual([]);
    }
  });

  it('3.1: the layers run from far to near, with the back wall behind the furniture and columns, and the arch and drapes in front', () => {
    const names = (id: string) => (HALL_BANDS[id] ?? []).map((band) => band.name);
    expect(names('layer-1')).toEqual(['hall-wall']);
    expect(names('layer-2')).toEqual(expect.arrayContaining(['hall-columns', 'hall-furniture']));
    expect(names('layer-4')).toEqual(['hall-arch', 'hall-drape-left', 'hall-drape-right']);
    expect(HALL_BANDS['layer-3']).toBeUndefined();
  });

  it('3.7: every band is a placeholder of a sprite slot, so a file replaces it without a logic change', () => {
    for (const bands of Object.values(HALL_BANDS)) {
      for (const band of bands) {
        expect(band.placeholder, band.name).toBeDefined();
        expect(SPRITE_NAMES).toContain(band.placeholder?.slot);
      }
    }
    const layers = sceneLayersOf('hall');
    expect(layers.map((layer) => layer.id)).toEqual(['layer-0', 'layer-1', 'layer-2', 'layer-3', 'layer-4']);
    expect(layers.find((layer) => layer.id === 'layer-1')?.shapes.length).toBeGreaterThan(0);
    expect(layers.find((layer) => layer.id === 'layer-4')?.shapes.length).toBe(3);
  });

  it('3.5: no foreground band, at the size its art will have, overlaps an echo slot, the door slot or a candle, at the largest hit radius', () => {
    const slots = [...hallContent.echoes.slots, ...hallContent.candles.slots].map((slot) => ({ x: slot.x, y: slot.y, r: TUNING.hitRadiusMax }));
    for (const band of HALL_BANDS['layer-4'] ?? []) {
      // The placeholder's own bounds are fractions of the frame, in the same unit as the slots once the aspect is applied.
      const placeholder = band.placeholder?.bounds;
      if (placeholder === undefined) throw new Error(`${band.name} has no placeholder`);
      const rect = { x0: placeholder.x0 * ASPECT, x1: placeholder.x1 * ASPECT, y0: placeholder.y0, y1: placeholder.y1 };
      for (const slot of slots) {
        const clear = rect.x1 <= slot.x - slot.r || rect.x0 >= slot.x + slot.r || rect.y1 <= slot.y - slot.r || rect.y0 >= slot.y + slot.r;
        expect(clear, `${band.name} against the slot at ${slot.x}, ${slot.y}`).toBe(true);
      }
    }
    // The art of the wall covers the whole frame with an edge to spare, so the head parallax never shows its border (Req 3.6).
    const wall = (HALL_BANDS['layer-1'] ?? [])[0];
    if (wall === undefined) throw new Error('no wall band');
    const cover = imageRect({ source: null, width: 3840, height: 1440, ...wall.art }, ASPECT);
    expect(cover.x0).toBeLessThanOrEqual(0);
    expect(cover.x1).toBeGreaterThanOrEqual(ASPECT);
    expect(cover.y0).toBeLessThanOrEqual(0);
    expect(cover.y1).toBeGreaterThanOrEqual(1);
  });

  it('3.1: the hall is a backdrop of the scene, with its bands', () => {
    expect(bandsOf('hall')).toBe(HALL_BANDS);
  });
});

describe('the hall backdrop (sceneSetup.ts, hall-level requirements 2.3, 10.3)', () => {
  const quiet = { paused: false, holdActive: false };

  /** The session, the backdrop and the stage of every frame from the start at the door, through the hall, to Bloom. */
  function route(motion: MotionLevel): { phase: SessionState['phase']; stage: SessionState['stage']; cover: number; backdrop: Backdrop }[] {
    const input = { dtMs: TUNING.maxClockStepMs, motion, suspension: quiet };
    let state = stepSession(createSession(segments), { kind: 'startAt', stage: 'whisper-hall' }, input).state;
    let backdrop: Backdrop = 'whisper';
    const trace: { phase: SessionState['phase']; stage: SessionState['stage']; cover: number; backdrop: Backdrop }[] = [];
    const note = () => {
      backdrop = backdropOf(state, motion, backdrop);
      trace.push({ phase: state.phase, stage: state.stage, cover: state.travel?.cover ?? 0, backdrop });
    };
    note();
    state = stepSession(state, { kind: 'doorOpened' }, input).state;
    for (let i = 0; i < 100000 && state.stage !== 'whisper-hall'; i++) {
      state = stepSession(state, null, input).state;
      note();
    }
    state = stepSession(state, { kind: 'stageCompleted', stage: 'whisper-hall' }, input).state;
    note();
    for (let i = 0; i < 100000 && state.stage !== 'bloom'; i++) {
      state = stepSession(state, null, input).state;
      note();
    }
    return trace;
  }

  // The trace starts in front of the door (startAt), so the forest without its path is the backdrop from its first frame.
  it('2.3: the forest without its path is the backdrop at the door and while the door opens, and the hall from the arrival inside (Full and Gentle)', () => {
    for (const motion of ['full', 'gentle'] as const) {
      const trace = route(motion);
      const arrival = trace.findIndex((entry) => entry.stage === 'whisper-hall');
      expect(arrival).toBeGreaterThan(0);
      expect(trace.slice(0, arrival).every((entry) => entry.backdrop === 'door')).toBe(true);
      expect(trace[arrival]?.backdrop).toBe('hall');
    }
  });

  it('10.3: the hall stays the backdrop through the reward and the garden door, and the Bloom garden starts at its arrival (bloom-garden Req 1.1)', () => {
    for (const motion of ['full', 'gentle'] as const) {
      const trace = route(motion);
      const first = trace.findIndex((entry) => entry.backdrop === 'hall');
      const last = trace.length - 1;
      expect(trace[last]?.stage).toBe('bloom');
      expect(trace[last]?.backdrop).toBe('bloom');
      expect(trace.slice(first, last).every((entry) => entry.backdrop === 'hall')).toBe(true);
    }
  });

  it('2.3 10.3: in Reduced motion both switches are at the plateau of a cross-fade, where the cover is full', () => {
    const trace = route('reduced');
    const into = trace.findIndex((entry) => entry.backdrop === 'hall');
    expect(into).toBeGreaterThan(0);
    expect(trace[into]?.cover).toBeGreaterThanOrEqual(1);
    const out = trace.findIndex((entry, index) => index > into && entry.backdrop === 'bloom');
    expect(out).toBeGreaterThan(into);
    expect(trace[out]?.cover).toBeGreaterThanOrEqual(1);
    expect(trace.slice(0, into).every((entry) => entry.backdrop === 'door')).toBe(true);
    expect(trace.slice(into, out).every((entry) => entry.backdrop === 'hall')).toBe(true);
    expect(trace.slice(out).every((entry) => entry.backdrop === 'bloom')).toBe(true);
  });

  it('the lantern and the whisper backdrops are unchanged: the forest never becomes the hall before the hall stage', () => {
    const input = { dtMs: TUNING.maxClockStepMs, motion: 'full' as const, suspension: quiet };
    let state = stepSession(createSession(segments), { kind: 'startAt', stage: 'whisper-glade' }, input).state;
    expect(backdropOf(state, 'full', 'whisper')).toBe('whisper');
    state = stepSession(createSession(segments), { kind: 'startAt', stage: 'lantern-glade' }, input).state;
    expect(backdropOf(state, 'full', 'lantern')).toBe('lantern');
  });

  it('in front of the hall door the forest has no path and no hall (owner, 2026-12-03, 2026-12-04), and its far layers reach the bottom edge', () => {
    const input = { dtMs: TUNING.maxClockStepMs, motion: 'full' as const, suspension: quiet };
    const atDoor = stepSession(createSession(segments), { kind: 'startAt', stage: 'whisper-hall' }, input).state;
    expect(atDoor.phase).toBe('AT_DOOR');
    expect(backdropOf(atDoor, 'full', 'whisper')).toBe('door');
    const whisper = bandsOf('whisper');
    const door = bandsOf('door');
    const names = (bands: typeof door, id: string) => (bands[id] ?? []).map((band) => band.name);
    expect(names(whisper, 'layer-3')).toContain('glade2-ground');
    expect(door['layer-3'] ?? []).toEqual([]);
    expect(names(whisper, 'layer-2')).toContain('hall-exterior');
    // The far trees are drawn in the DOM behind the house (hallDecor.ts), so the canvas door backdrop leaves them out too.
    expect(names(door, 'layer-2')).toEqual(names(whisper, 'layer-2').filter((name) => name !== 'hall-exterior' && name !== 'forest-fartrees-b'));
    expect(door['layer-0']).toEqual(whisper['layer-0']);
    expect(door['layer-4']).toBe(whisper['layer-4']);
    // The far trees and the fog ended at 0.84 to 0.86 of the height; zoomed from the top centre they reach the bottom edge.
    for (const band of door['layer-2'] ?? []) expect(band.art.bounds.y1, band.name).toBeGreaterThanOrEqual(0.97);
    // The far trees are drawn in the DOM, behind the house (hallDecor.ts), so the canvas leaves them out of the door backdrop.
    expect((door['layer-2'] ?? []).find((band) => band.name === 'forest-fartrees-b')).toBeUndefined();
  });
});
