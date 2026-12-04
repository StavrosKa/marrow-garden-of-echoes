// The hall in the stage (hall-level requirements 2.1, 3.2, 3.3, 8.2 to 8.4, 9.3, 9.4, 10.1, 12). These tests run the real driver to
// the door, the hall and its reward, and read what the stage draws: the lines of the instruction, the markers, the head scale
// and the decoration (doors, candles, warmth, shape marks). Nothing here needs a browser: the decoration is a list of elements.
import { TUNING, type PointerInput } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { GARDEN_COPY } from '../copy/garden';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { activeHitAreas, createGarden, drawnTargetsOf, instructionKeyOf, stepGarden, type GardenEnv, type GardenFrame, type GardenState } from '../session/stageDriver';
import { SIMULATED_WRISTS, wholeFrameReach } from '../session/wholeFrame';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import hallJson from '../stages/whisper-hall/content.json';
import { createLighting, withCandlesLit, withRoomWarmed } from '../stages/whisper-hall/lighting';
import { HALL_TUNING } from '../stages/whisper-hall/tuning';
import { headScaleOf } from '../session/tuning';
import { stageHeadScale, requiredLineOf } from './GardenStage';
import { entranceGeometry, hallDecorOf } from './hallDecor';
import type { LayerItem } from './cameraLayer';

const ASPECT = 16 / 9;
const FRAME = { aspect: ASPECT, sceneScale: 1 };
const reach = wholeFrameReach(ASPECT);
const hall = loadWhisperHall(hallJson);
const env: GardenEnv = {
  content: { lantern: loadLanternGlade(lanternJson), whisper: loadWhisperGlade(whisperGladeJson), hall, bloom: loadBloom(bloomJson) },
  reach: { grids: reach.grids, activeWrists: SIMULATED_WRISTS, mapping: reach.mapping, frame: FRAME },
};
const segments = loadSegments(segmentsJson);
const REST: PointerInput = { wrist: 'right', valid: true, pos: { x: 0, y: 0 } };

function frame(over: Partial<GardenFrame> = {}): GardenFrame {
  return { event: null, presenceDt: TUNING.maxClockStepMs, sessionDt: TUNING.maxClockStepMs, motion: 'full', suspension: { paused: false, holdActive: false }, pointers: [], ...over };
}

const pointerOnActive = (state: GardenState): PointerInput[] => {
  const area = activeHitAreas(state, FRAME)[0];
  return area === undefined ? [] : [{ wrist: 'right', valid: true, pos: area.centre }];
};

const atDoor = (): GardenState => stepGarden(env, createGarden(segments), frame({ event: { kind: 'startAt', stage: 'whisper-hall' } })).state;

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

const decorOf = (state: GardenState, lighting = createLighting(hall.candles.slots.length), sessionMs = 0): LayerItem[] =>
  hallDecorOf({ state, frame: FRAME, content: hall, lighting, sessionMs, motion: 'full' });

const keys = (items: readonly LayerItem[]): string[] => items.map((item) => item.key);
const attr = (items: readonly LayerItem[], key: string, name: string): string | undefined => items.find((item) => item.key === key)?.attributes[name];

describe('the head scale of the stage (GardenStage.tsx, hall-level requirement 3.2)', () => {
  it('3.2: inside the hall the head offsets are scaled by the hall scale as well, and elsewhere only by the motion level', () => {
    const state = inHall();
    for (const motion of ['full', 'gentle', 'reduced'] as const) {
      expect(stageHeadScale(motion, state.stage)).toBeCloseTo(headScaleOf(motion) * HALL_TUNING.hallHeadScale, 12);
      expect(stageHeadScale(motion, null)).toBe(headScaleOf(motion));
    }
    expect(stageHeadScale('full', atDoor().stage)).toBe(headScaleOf('full'));
  });
});

describe('the lines the stage shows in the hall (requirements 1.1, 6.3, 7.1, 12)', () => {
  it('1.1: the arch line shows at the door, then the handle line, and both are required lines', () => {
    const state = atDoor();
    expect(instructionKeyOf(state)).toBe('hall.arch');
    expect(GARDEN_COPY.hall.arch).toBe('Hold your light on the stone arch.');
    // The line is required in front of the door, so the quiet hint never replaces it (Req 15.3) and the player reads it.
    expect(requiredLineOf(state)).toBe('hall.arch');
    const handle = pastArch();
    expect(instructionKeyOf(handle)).toBe('hall.door');
    expect(GARDEN_COPY.hall.door).toBe('Hold your light on the door handle.');
    expect(requiredLineOf(handle)).toBe('hall.door');
  });

  it('6.3: "Watch." shows in the playback, and the line is required while the stage is in play', () => {
    const state = inHall();
    expect(instructionKeyOf(state)).toBe('hall.watch');
    expect(requiredLineOf(state)).toBe('hall.watch');
  });
});

describe('the decoration of the hall (hallDecor.ts)', () => {
  it('the handle slot is the handle of the drawn door, and the house stands on the arch at half its width among the far trees', () => {
    const { house, handle } = entranceGeometry(ASPECT);
    expect(hall.door.slot.x).toBeCloseTo((handle.x / 100) * ASPECT, 3);
    expect(hall.door.slot.y).toBeCloseTo(handle.y / 100, 3);
    expect(house.width).toBe(16);
    expect((house.left + house.width / 2) / 100 * ASPECT).toBeCloseTo(hall.arch.slot.x, 2);
  });

  it('2.1: at the arch nothing is drawn; after it the door in front of the hall is in the picture, shut, with the handle ring', () => {
    expect(keys(decorOf(atDoor()))).toEqual([]);
    const items = decorOf(pastArch());
    expect(keys(items)).toEqual(['door-entrance', 'door-entrance-leaf', 'hall-handle']);
    expect(attr(items, 'door-entrance', 'data-open')).toBe('0.00');
    expect(attr(items, 'door-entrance', 'data-door')).toBe('entrance');
  });

  it('8.1 3.3: in the hall there are six candles, all unlit at first, the warm wash, and the back door, shut', () => {
    const items = decorOf(inHall());
    const candles = keys(items).filter((key) => key.startsWith('candle-'));
    expect(candles).toHaveLength(hall.candles.slots.length);
    for (const key of candles) expect(attr(items, key, 'data-lit')).toBe('no');
    expect(keys(items)).toContain('hall-warmth');
    expect(attr(items, 'door-back', 'data-open')).toBe('0.00');
    expect(keys(items)).not.toContain('door-entrance');
  });

  it('9.3: each echo object has its own shape mark, and the marks are told apart by shape and not by colour alone', () => {
    const items = decorOf(inHall());
    const marks = hall.echoes.objects.map((object) => attr(items, `mark-${object.stem}`, 'data-mark'));
    expect(marks).toEqual(hall.echoes.objects.map((object) => object.mark));
    expect(new Set(marks).size).toBe(3);
    const styleOf = (stem: string) => items.find((item) => item.key === `mark-${stem}`)?.style ?? {};
    const shapes = hall.echoes.objects.map((object) => styleOf(object.stem)['clip-path'] ?? styleOf(object.stem)['border-radius']);
    expect(new Set(shapes).size).toBe(3);
  });

  it('9.4: the mark of the item whose cue is on in the playback is lit, and the others are not', () => {
    let state = inHall();
    let cue: string | undefined;
    for (let i = 0; i < 400 && cue === undefined; i++) {
      state = stepGarden(env, state, frame({ pointers: [REST] })).state;
      cue = drawnTargetsOf(state, FRAME, state.view.interaction).find((target) => target.shape === 'echo' && target.lit)?.id;
    }
    expect(cue).toBeDefined();
    const items = decorOf(state);
    for (const object of hall.echoes.objects) expect(attr(items, `mark-${object.stem}`, 'data-lit')).toBe(object.stem === cue ? 'yes' : 'no');
  });

  it('8.2 8.3: a lit candle rises over candleEaseMs, and the warm wash follows the warmth', () => {
    const state = inHall();
    let lighting = withCandlesLit(createLighting(hall.candles.slots.length), 3, 3, 1000);
    lighting = withRoomWarmed(lighting, 0.5, 1000);
    const start = decorOf(state, lighting, 1000);
    expect(attr(start, 'candle-0', 'data-lit')).toBe('no');
    const middle = decorOf(state, lighting, 1000 + HALL_TUNING.candleEaseMs / 2);
    expect(attr(middle, 'candle-0', 'data-lit')).toBe('yes');
    expect(Number(attr(middle, 'candle-0', 'data-light'))).toBeGreaterThan(0);
    expect(Number(attr(middle, 'candle-0', 'data-light'))).toBeLessThan(1.2);
    const end = decorOf(state, lighting, 1000 + HALL_TUNING.warmthEaseMs);
    expect(attr(end, 'hall-warmth', 'data-warmth')).toBe('0.50');
    expect(attr(end, 'candle-3', 'data-lit')).toBe('no');
  });

  it('8.2 9.7: every change of light is a CSS transition of at least the steering minimum, so nothing flashes', () => {
    const items = decorOf(inHall());
    const transitions = items.map((item) => item.style.transition).filter((value): value is string => value !== undefined);
    expect(transitions.length).toBeGreaterThan(0);
    for (const value of transitions) {
      for (const [, ms] of value.matchAll(/(\d+)ms/g)) expect(Number(ms)).toBeGreaterThanOrEqual(TUNING.uiMinLightEaseMs);
    }
  });

  it('every element is aria-hidden and takes no pointer: nothing in the decoration is a control', () => {
    for (const state of [atDoor(), inHall()]) {
      for (const item of decorOf(state)) {
        expect(item.attributes['aria-hidden']).toBe('true');
        expect(item.style['pointer-events']).toBe('none');
      }
    }
  });

  it('the same state and time give the same elements: the decoration reads nothing else', () => {
    const state = inHall();
    expect(decorOf(state)).toEqual(decorOf(state));
  });
});
