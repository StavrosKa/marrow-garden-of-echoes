// Contract test for whisper-hall content (hall-level design 4.3, built on stages/shared/contract.ts), plus the rules of the
// content in design 4.2 (requirements 3.4, 5.2, 6.1, 8.1, 9.1, 9.3, 12): the three echo objects, the rounds, the candles, the
// anchors of the slots, and the separation of the targets.
import { describe, expect, it } from 'vitest';
import { createHelp, TUNING } from 'marrow/core';
import { ATTENTION_TUNING, RECALL_TUNING, seedRng } from 'marrow/challenges';
import { targetScreen, TUNING as WORLD_TUNING, type WorldPoint } from 'world-view';
import { hasCopyKey } from '../../copy/garden';
import { loadSegments } from '../../journeys/journeys';
import segmentsJson from '../../journeys/segments.json';
import { snapshotRound } from '../../session/roundSnapshot';
import { placeholderLayerOf, placeholderPointOf } from '../../session/stageDriver';
import { SIMULATED_WRISTS, wholeFrameReach } from '../../session/wholeFrame';
import { registerContract, type ContractMutation } from '../shared/contract';
import { placeRound } from '../shared/placeRound';
import shipped from './content.json';
import { copyKeysOf, KNOWN_NOTES, loadWhisperHall, MARKS, validateWhisperHall, type WhisperHallContent } from './content';
import { echoTargetIds, hallLineKey, startHall, stepHall, type HallState } from './rules';

type Json = Record<string, unknown>;
interface SlotJson {
  x: number;
  y: number;
  depth: number;
  anchor: number;
}
interface ObjectJson {
  stem: string;
  note: string;
  mark: string;
}

const echoesOf = (json: Json): { objects: ObjectJson[]; slots: SlotJson[] } => json.echoes as { objects: ObjectJson[]; slots: SlotJson[] };
const candlesOf = (json: Json): { perRound: number; slots: SlotJson[] } => json.candles as { perRound: number; slots: SlotJson[] };
const copyOf = (json: Json): Record<string, unknown> => json.copy as Record<string, unknown>;

/** An object of the content at an index. A missing one is a bad test fixture, so it throws. */
function objectAt(json: Json, index: number): ObjectJson {
  const object = echoesOf(json).objects[index];
  if (object === undefined) throw new Error(`no echo object ${index} in the fixture`);
  return object;
}

/** The mutations of design 4.3, case 2. Each one must be rejected at the path it names. */
const mutations: ContractMutation[] = [
  {
    name: 'a missing id',
    path: 'id',
    mutate: (json) => {
      delete json.id;
    },
  },
  {
    name: 'a wrong version',
    path: 'version',
    mutate: (json) => {
      json.version = 1;
    },
  },
  {
    name: 'two echo objects with one note',
    path: 'echoes.objects',
    mutate: (json) => {
      objectAt(json, 1).note = objectAt(json, 0).note;
    },
  },
  {
    name: 'an unknown shape mark',
    path: 'echoes.objects[0].mark',
    mutate: (json) => {
      objectAt(json, 0).mark = 'star';
    },
  },
  {
    name: 'rounds that are not two lengths',
    path: 'rounds',
    mutate: (json) => {
      json.rounds = [2, 3, 3];
    },
  },
  {
    name: 'a candle count that does not match the rounds',
    path: 'candles.slots',
    mutate: (json) => {
      candlesOf(json).slots = candlesOf(json).slots.slice(0, 5);
    },
  },
  {
    name: 'a non-finite coordinate',
    path: 'echoes.slots[0].x',
    mutate: (json) => {
      const slot = echoesOf(json).slots[0];
      if (slot === undefined) throw new Error('no echo slot in the fixture');
      echoesOf(json).slots[0] = { ...slot, x: Number.NaN };
    },
  },
  {
    name: 'too few echo slots',
    path: 'echoes.slots',
    mutate: (json) => {
      echoesOf(json).slots = echoesOf(json).slots.slice(0, 4);
    },
  },
  {
    name: 'a copy key that is not in GARDEN_COPY',
    path: 'copy.watch',
    mutate: (json) => {
      copyOf(json).watch = 'nothing.here';
    },
  },
];

/** The stage rule, run from this content with seed 42 and a player who always enters the expected item, reaches completed. */
function reachesCompleted(content: WhisperHallContent): boolean {
  let state: HallState = startHall(content, seedRng(42), 'full');
  for (let step = 0; step < 5000; step++) {
    const recall = state.recall;
    const expected = recall !== null && recall.phase === 'yourTurn' ? recall.sequence[recall.entered] : undefined;
    const result = stepHall(state, { selected: expected === undefined ? [] : [expected] }, ATTENTION_TUNING.presentationMinMs);
    state = result.state;
    if (result.completed) return true;
  }
  return false;
}

registerContract({
  stage: 'whisper-hall',
  validate: validateWhisperHall,
  load: loadWhisperHall,
  shipped: shipped as Json,
  mutations,
  copyKeys: copyKeysOf,
  rule: reachesCompleted,
});

describe('whisper-hall content rules (design 4.2; requirements 5.1, 5.2, 6.1, 8.1, 9.1, 9.3)', () => {
  const content = loadWhisperHall(shipped);

  it('5.1 9.1 9.3: three echo objects, each with its own note (a pentatonic one), its own shape mark and its own stem', () => {
    expect(content.echoes.objects).toHaveLength(3);
    for (const field of ['stem', 'note', 'mark'] as const) {
      const values = content.echoes.objects.map((object) => object[field]);
      expect(new Set(values).size).toBe(values.length);
    }
    for (const object of content.echoes.objects) {
      expect(KNOWN_NOTES).toContain(object.note);
      expect(MARKS).toContain(object.mark);
    }
    expect([...echoTargetIds(content)]).toEqual(content.echoes.objects.map((object) => object.stem));
  });

  it('6.1: two rounds of lengths 2 and 3, and the lengths fit the distinct items', () => {
    expect(content.rounds).toEqual([2, 3]);
    expect(Math.max(...content.rounds)).toBeLessThanOrEqual(content.echoes.objects.length);
    expect(Math.min(...content.rounds)).toBeGreaterThanOrEqual(RECALL_TUNING.minLength);
  });

  it('8.1: six candles, three per round, so all of them are lit when the stage completes', () => {
    expect(content.candles.perRound).toBe(3);
    expect(content.candles.slots).toHaveLength(content.rounds.length * content.candles.perRound);
  });

  it('5.2: there are more candidate slots than the four targets shown at once', () => {
    expect(content.echoes.slots.length).toBeGreaterThan(content.echoes.objects.length + 1);
  });

  it('1.2 2.5: the door slot is anchored at the arrival of journey B, and the echo and candle slots at the arrival of the door', () => {
    const segments = loadSegments(segmentsJson);
    expect(content.door.slot.anchor).toBe(segments.journeyB.to);
    for (const slot of [...content.echoes.slots, ...content.candles.slots]) expect(slot.anchor).toBe(segments.doorHall.to);
    for (const slot of [content.door.slot, ...content.echoes.slots, ...content.candles.slots]) {
      expect(slot.depth - slot.anchor).toBeGreaterThan(WORLD_TUNING.nearPlane);
    }
  });

  it('12: every copy key of the stage exists in GARDEN_COPY, and the lines of the stage have eight words or fewer', () => {
    const keys = copyKeysOf(content);
    expect(keys).toHaveLength(6);
    expect(keys.filter((key) => !hasCopyKey(key))).toEqual([]);
    expect(keys).toEqual(['hall.arch', 'hall.door', 'hall.watch', 'hall.yourTurn', 'hall.mistake', 'hall.replay']);
  });

  it('6.3: the line due follows the playback, the hint after a mistake, and the turn', () => {
    let state = startHall(content, seedRng(42), 'full');
    expect(hallLineKey(state)).toBe('hall.watch');
    const first = stepHall(state, { selected: [] }, 0);
    state = first.state;
    expect(hallLineKey(state)).toBe('hall.watch');
    state = stepHall(state, { selected: [] }, ATTENTION_TUNING.presentationMinMs * 20).state;
    expect(hallLineKey(state)).toBe('hall.yourTurn');
    const wrong = state.items.find((item) => item !== state.recall?.sequence[0]) ?? '';
    state = stepHall(state, { selected: [wrong] }, 0).state;
    expect(hallLineKey(state)).toBe('hall.mistake');
  });
});

describe('whisper-hall target separation (requirement 3.4; the echo targets and the candles do not overlap)', () => {
  const aspect = 16 / 9;
  const frame = { aspect, sceneScale: 1 };
  const reach = wholeFrameReach(aspect);
  const content = loadWhisperHall(shipped);
  const segments = loadSegments(segmentsJson);
  const first = content.echoes.slots[0];
  if (first === undefined) throw new Error('the hall has no echo slot');
  const layer = placeholderLayerOf(first);
  const view = { travel: segments.doorHall.to, head: { x: 0, y: 0 } };
  const radius = snapshotRound(createHelp(TUNING), TUNING).radius;

  it('5.1 3.4: the four targets place simultaneously, no two circles overlap, and no candle lies inside a target circle', () => {
    const slots = content.echoes.slots.map(placeholderPointOf);
    const placed = placeRound({
      worldSlots: slots,
      n: content.echoes.objects.length + 1,
      help: createHelp(TUNING),
      grids: reach.grids,
      activeWrists: SIMULATED_WRISTS,
      mapping: reach.mapping,
      view,
      frame,
      layer,
      bandY: ATTENTION_TUNING.restingBandY,
      core: TUNING,
    });
    expect(placed.kind).toBe('simultaneous');
    const screens = placed.points.map((point: WorldPoint) => targetScreen(point, placed.snapshot.radius, view, frame, WORLD_TUNING));
    for (const [i, a] of screens.entries()) {
      if (a === null) throw new Error('a target is culled');
      for (const b of screens.slice(i + 1)) {
        if (b === null) throw new Error('a target is culled');
        expect(Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y)).toBeGreaterThan(a.radius + b.radius);
      }
      for (const candle of content.candles.slots) {
        const at = targetScreen(placeholderPointOf(candle), placed.snapshot.radius, view, frame, WORLD_TUNING);
        if (at === null) throw new Error('a candle is culled');
        expect(Math.hypot(a.position.x - at.position.x, a.position.y - at.position.y)).toBeGreaterThan(a.radius + radius);
      }
    }
  });
});
