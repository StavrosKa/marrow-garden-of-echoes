// The owner's art in the hall's decoration (art-and-theme task 4): the candles, the doors and the echo swirl are drawn from their
// files once they have loaded, and keep their placeholder shapes until then. The art store is stubbed: a test names the files
// that "have loaded", and no image is decoded.
import { TUNING, type PointerInput } from 'marrow/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArtName } from '../scene/artRegistry';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { activeHitAreas, createGarden, stepGarden, type GardenEnv, type GardenFrame, type GardenState } from '../session/stageDriver';
import { SIMULATED_WRISTS, wholeFrameReach } from '../session/wholeFrame';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import hallJson from '../stages/whisper-hall/content.json';
import { createLighting } from '../stages/whisper-hall/lighting';
import type { LayerItem } from './cameraLayer';
import { hallDecorOf, swirlAngle } from './hallDecor';

const loaded = new Set<ArtName>();
vi.mock('../scene/artStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../scene/artStore')>();
  return {
    ...actual,
    artOf: (name: ArtName) => (loaded.has(name) ? { colour: {}, grey: undefined, width: 512, height: 512, flipX: false } : undefined),
    artCssOf: (name: ArtName) => (loaded.has(name) ? { url: `url("/art/${name}.webp")`, width: name.startsWith('candle') ? 256 : 907, height: name.startsWith('candle') ? 512 : 1400 } : undefined),
  };
});

const ASPECT = 16 / 9;
const FRAME = { aspect: ASPECT, sceneScale: 1 };
const reach = wholeFrameReach(ASPECT);
const hall = loadWhisperHall(hallJson);
const env: GardenEnv = {
  content: { lantern: loadLanternGlade(lanternJson), whisper: loadWhisperGlade(whisperGladeJson), hall, bloom: loadBloom(bloomJson) },
  reach: { grids: reach.grids, activeWrists: SIMULATED_WRISTS, mapping: reach.mapping, frame: FRAME },
};

function frame(over: Partial<GardenFrame> = {}): GardenFrame {
  return { event: null, presenceDt: TUNING.maxClockStepMs, sessionDt: TUNING.maxClockStepMs, motion: 'full', suspension: { paused: false, holdActive: false }, pointers: [], ...over };
}

const pointerOnActive = (state: GardenState): PointerInput[] => {
  const area = activeHitAreas(state, FRAME)[0];
  return area === undefined ? [] : [{ wrist: 'right', valid: true, pos: area.centre }];
};

const atDoor = (): GardenState => stepGarden(env, createGarden(loadSegments(segmentsJson)), frame({ event: { kind: 'startAt', stage: 'whisper-hall' } })).state;

/** In front of the door after the stone arch: the house, its door and the handle target (owner, 2026-12-04). */
function pastArch(): GardenState {
  let state = atDoor();
  for (let i = 0; i < 4000 && state.stage?.kind === 'hall-door' && state.stage.rule.phase === 'arch'; i++) {
    state = stepGarden(env, state, frame({ pointers: pointerOnActive(state) })).state;
  }
  return state;
}

function inHall(): GardenState {
  let state = atDoor();
  for (let i = 0; i < 4000 && state.stage?.kind !== 'hall'; i++) state = stepGarden(env, state, frame({ pointers: pointerOnActive(state) })).state;
  return state;
}

const decorOf = (state: GardenState, sessionMs = 0, motion: 'full' | 'gentle' | 'reduced' = 'full'): LayerItem[] =>
  hallDecorOf({ state, frame: FRAME, content: hall, lighting: createLighting(hall.candles.slots.length), sessionMs, motion });

const item = (items: readonly LayerItem[], key: string): LayerItem | undefined => items.find((entry) => entry.key === key);
const keys = (items: readonly LayerItem[]): string[] => items.map((entry) => entry.key);

beforeEach(() => loaded.clear());

describe('the hall decoration with the owner art (art-and-theme task 4)', () => {
  it('without the files, the candles and the doors keep their placeholder shapes, and no swirl is drawn', () => {
    const items = decorOf(inHall());
    expect(item(items, 'candle-0')?.attributes['data-art']).toBe('no');
    expect(item(items, 'candle-0')?.style['background-image']).toBeUndefined();
    expect(keys(items)).not.toContain('door-back-frame');
    expect(keys(items).some((key) => key.startsWith('swirl-'))).toBe(false);
  });

  it('with the candle files, each candle shows the unlit file, and keeps its data attributes', () => {
    loaded.add('candle-unlit').add('candle-lit');
    const items = decorOf(inHall());
    const candle = item(items, 'candle-0');
    expect(candle?.attributes['data-art']).toBe('yes');
    expect(candle?.attributes['data-lit']).toBe('no');
    expect(candle?.style['background-image']).toBe('url("/art/candle-unlit.webp")');
  });

  it('with the door files, the front door is its light, its leaf and its frame, in that order, and the leaf turns on its hinge', () => {
    loaded.add('hall-door-frame').add('hall-door-leaf').add('hall-exterior');
    // At the arch neither the house nor its door is there; after it, the house stands behind the door and the handle ring over it.
    expect(keys(decorOf(atDoor()))).toEqual([]);
    const items = decorOf(pastArch());
    expect(keys(items)).toEqual(['hall-house', 'door-entrance', 'door-entrance-leaf', 'door-entrance-frame', 'hall-handle']);
    expect(item(items, 'hall-house')?.style['background-image']).toBe('url("/art/hall-exterior.webp")');
    expect(item(items, 'door-entrance')?.attributes['data-open']).toBe('0.00');
    expect(item(items, 'door-entrance-leaf')?.style['background-image']).toBe('url("/art/hall-door-leaf.webp")');
    expect(item(items, 'door-entrance-leaf')?.style['transform-origin']).toBe('29.3% center');
    expect(item(items, 'door-entrance-frame')?.style['background-image']).toBe('url("/art/hall-door-frame.webp")');
  });

  it('the back door uses its own files, not the front door files', () => {
    loaded.add('hall-door-frame').add('hall-door-leaf').add('hall-backdoor-frame').add('hall-backdoor-leaf');
    const items = decorOf(inHall());
    expect(item(items, 'door-back-frame')?.style['background-image']).toBe('url("/art/hall-backdoor-frame.webp")');
  });

  it('with the swirl file, each echo object has a swirl under its shape mark, turned by the session time', () => {
    loaded.add('echo-swirl');
    const items = decorOf(inHall(), 3000);
    for (const object of hall.echoes.objects) {
      const order = keys(items);
      expect(order.indexOf(`swirl-${object.stem}`)).toBeGreaterThanOrEqual(0);
      expect(order.indexOf(`swirl-${object.stem}`)).toBeLessThan(order.indexOf(`mark-${object.stem}`));
      expect(item(items, `swirl-${object.stem}`)?.attributes['data-angle']).toBe(swirlAngle(3000, 'full').toFixed(1));
    }
  });
});

describe('the shape marks over the orb', () => {
  it('over the owner orb each mark is smaller, so the orb shows around it, and keeps its shape', () => {
    const width = (items: readonly LayerItem[], stem: string) => Number.parseFloat(item(items, `mark-${stem}`)?.style.width ?? 'NaN');
    const without = decorOf(inHall());
    loaded.add('echo-orb');
    const over = decorOf(inHall());
    for (const object of hall.echoes.objects) {
      expect(width(over, object.stem)).toBeLessThan(width(without, object.stem) / 2);
      expect(item(over, `mark-${object.stem}`)?.attributes['data-mark']).toBe(object.mark);
    }
  });
});

describe('the swirl angle', () => {
  it('turns with the session time in Full, half as fast in Gentle, and not at all in Reduced', () => {
    expect(swirlAngle(0, 'full')).toBe(0);
    expect(swirlAngle(3000, 'full')).toBeCloseTo(90, 9);
    expect(swirlAngle(3000, 'gentle')).toBeCloseTo(45, 9);
    expect(swirlAngle(3000, 'reduced')).toBe(0);
  });

  it('stays the same while the session time does not move (Pause and the tracking hold)', () => {
    expect(swirlAngle(4321, 'full')).toBe(swirlAngle(4321, 'full'));
  });
});
