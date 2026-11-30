// The Bloom layer table and backdrop (bloom-garden design section 8.1; requirements 1.1 to 1.3).
import { checkDepthScaling, resolveLayerTable, TUNING as WORLD_TUNING, validateLayerTable, type SegmentSpec } from 'world-view';
import { describe, expect, it } from 'vitest';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { createSession, stepSession } from '../session/machine';
import { hasGrey } from './artRegistry';
import { BLOOM_BANDS, BLOOM_LAYERS } from './bloomLayers';
import { INTERACTION_LAYER } from './forestLayers';
import { backdropOf, sceneLayersOf } from './sceneSetup';

const segments = loadSegments(segmentsJson);

describe('the Bloom layer table (bloomLayers.ts)', () => {
  it('the table is valid, has the interaction layer, and passes the depth scaling of every segment', () => {
    expect(validateLayerTable(BLOOM_LAYERS)).toEqual([]);
    expect(BLOOM_LAYERS).toContain(INTERACTION_LAYER);
    const layers = resolveLayerTable(BLOOM_LAYERS, WORLD_TUNING);
    for (const journey of ['journeyA', 'journeyB', 'doorHall', 'doorGarden'] as const) {
      const spec: SegmentSpec = { id: journey, kind: journey.startsWith('door') ? 'door' : 'journey', ...segments[journey] };
      expect(checkDepthScaling(layers, spec, WORLD_TUNING)).toEqual([]);
    }
  });

  it('1.3: the garden and its ground are its two files, each with a placeholder; nothing stands in front of the controls', () => {
    const names = Object.values(BLOOM_BANDS).flatMap((bands) => bands.map((band) => band.name));
    expect(names).toEqual(['bloom-backdrop', 'bloom-ground']);
    for (const bands of Object.values(BLOOM_BANDS)) for (const band of bands) expect(band.placeholder?.slot).toBe(band.name);
    expect(BLOOM_BANDS['layer-4']).toBeUndefined();
  });

  it('1.2: Bloom is fully coloured: its files have no grey version', () => {
    expect(hasGrey('bloom-backdrop')).toBe(false);
    expect(hasGrey('bloom-ground')).toBe(false);
    expect(sceneLayersOf('bloom').length).toBe(BLOOM_LAYERS.length);
  });

  it('1.1: Bloom has its own backdrop as soon as its stage is active, and keeps it', () => {
    const input = { dtMs: 0, motion: 'full' as const, suspension: { paused: false, holdActive: false } };
    const bloom = stepSession(createSession(segments), { kind: 'startAt', stage: 'bloom' }, input).state;
    expect(backdropOf(bloom, 'full', 'whisper')).toBe('bloom');
    expect(backdropOf(createSession(segments), 'full', 'bloom')).toBe('bloom');
  });
});
