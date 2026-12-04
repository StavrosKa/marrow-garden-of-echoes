// The keyboard equivalent of the hall targets (hall-level Req 14.3). The real driver runs to the door and into the hall; a held
// key's pointer then does what a held mouse does: it opens the door and enters an echo object by the usual dwell.
import { TUNING, type PointerInput } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { hasCopyKey } from '../copy/garden';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { createGarden, drawnTargetsOf, stepGarden, type GardenEnv, type GardenFrame, type GardenState } from '../session/stageDriver';
import { SIMULATED_WRISTS, wholeFrameReach } from '../session/wholeFrame';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import hallJson from '../stages/whisper-hall/content.json';
import { ARCH_TARGET_ID, DOOR_TARGET_ID } from '../stages/whisper-hall/rules';
import { isPressKey, keyPointerOf, keyTargetsOf } from './keyboardTargets';

const ASPECT = 16 / 9;
const FRAME = { aspect: ASPECT, sceneScale: 1 };
const reach = wholeFrameReach(ASPECT);
const env: GardenEnv = {
  content: {
    lantern: loadLanternGlade(lanternJson),
    whisper: loadWhisperGlade(whisperGladeJson),
    hall: loadWhisperHall(hallJson),
    bloom: loadBloom(bloomJson),
  },
  reach: { grids: reach.grids, activeWrists: SIMULATED_WRISTS, mapping: reach.mapping, frame: FRAME },
};
const segments = loadSegments(segmentsJson);
const REST: PointerInput = { wrist: 'right', valid: true, pos: { x: 0, y: 0 } };

function frame(pointers: PointerInput[]): GardenFrame {
  return { event: null, presenceDt: TUNING.maxClockStepMs, sessionDt: TUNING.maxClockStepMs, motion: 'full', suspension: { paused: false, holdActive: false }, pointers };
}

const targetsOf = (state: GardenState) => drawnTargetsOf(state, FRAME, state.view.interaction);
const atDoor = (): GardenState => stepGarden(env, createGarden(segments), { ...frame([]), event: { kind: 'startAt', stage: 'whisper-hall' } }).state;

/** Holds the key on the arch until the handle is up. */
const pastArch = (): GardenState => holdUntil(atDoor(), ARCH_TARGET_ID, (next) => next.stage?.kind === 'hall-door' && next.stage.rule.phase === 'door');

/** Holds the key on this target until the stage has changed, or the frames run out. */
function holdUntil(state: GardenState, id: string, done: (next: GardenState) => boolean, frames = 4000): GardenState {
  let current = state;
  for (let i = 0; i < frames && !done(current); i++) {
    const held = keyPointerOf(targetsOf(current), id);
    current = stepGarden(env, current, frame(held === null ? [REST] : [held])).state;
  }
  return current;
}

describe('the keyboard buttons of the hall (keyboardTargets.ts, Req 14.3)', () => {
  it('at the door there is one button, for the arch, and after it one for the handle, each active', () => {
    const keys = keyTargetsOfState(atDoor());
    expect(keys.map((key) => key.id)).toEqual([ARCH_TARGET_ID]);
    expect(keys[0]?.nameKey).toBe('hall.keyArch');
    expect(keys[0]?.active).toBe(true);
    const handle = keyTargetsOfState(pastArch());
    expect(handle.map((key) => key.id)).toEqual([DOOR_TARGET_ID]);
    expect(handle[0]?.nameKey).toBe('hall.keyDoor');
    expect(handle[0]?.active).toBe(true);
  });

  it('a held key on the door opens it, as a held pointer does, and the hall follows', () => {
    const state = holdUntil(pastArch(), DOOR_TARGET_ID, (next) => next.stage?.kind === 'hall');
    expect(state.stage?.kind).toBe('hall');
  });

  it('in the hall there are the three echo objects in their fixed order, then the replay target, each with a name from the copy', () => {
    const state = holdUntil(pastArch(), DOOR_TARGET_ID, (next) => next.stage?.kind === 'hall');
    const keys = keyTargetsOfState(state);
    expect(keys.map((key) => key.nameKey)).toEqual(['hall.keyEchoFirst', 'hall.keyEchoSecond', 'hall.keyEchoThird', 'hall.replay']);
    for (const key of keys) {
      expect(hasCopyKey(key.nameKey), key.nameKey).toBe(true);
    }
    // The order is the authored place of the objects, so it does not depend on the sequence: two states give the same names.
    expect(keyTargetsOfState(holdUntil(pastArch(), DOOR_TARGET_ID, (next) => next.stage?.kind === 'hall')).map((key) => key.id)).toEqual(keys.map((key) => key.id));
  });

  it('no pointer is given for nothing held, an unknown id, or a target that is not active', () => {
    const state = atDoor();
    expect(keyPointerOf(targetsOf(state), null)).toBeNull();
    expect(keyPointerOf(targetsOf(state), 'nothing')).toBeNull();
    const inactive = targetsOf(state).map((target) => ({ ...target, active: false }));
    expect(keyPointerOf(inactive, DOOR_TARGET_ID)).toBeNull();
  });

  it('only Enter and Space press a button', () => {
    expect(isPressKey('Enter')).toBe(true);
    expect(isPressKey(' ')).toBe(true);
    for (const key of ['Tab', 'a', 'Escape', 'ArrowRight']) expect(isPressKey(key), key).toBe(false);
  });
});

function keyTargetsOfState(state: GardenState) {
  return keyTargetsOf(targetsOf(state));
}

describe('the keyboard buttons of Bloom (keyboardTargets.ts, bloom-garden Req 10.1)', () => {
  const bloomIn = (): GardenState => stepGarden(env, createGarden(segments), { ...frame([]), event: { kind: 'startAt', stage: 'bloom' } }).state;

  it('10.1: the Bloom controls have buttons in a fixed order, named from the copy', () => {
    const keys = keyTargetsOfState(bloomIn());
    expect(keys.map((key) => key.id)).toEqual(['bloom:draw', 'bloom:save']);
    expect(keys.map((key) => key.nameKey)).toEqual(['bloom.keyDraw', 'bloom.keySave']);
    for (const key of keys) expect(hasCopyKey(key.nameKey)).toBe(true);
  });

  it('10.1: a held key on Draw starts drawing, by the usual dwell', () => {
    const drawing = holdUntil(bloomIn(), 'bloom:draw', (s) => s.stage?.kind === 'bloom' && s.stage.rule.mode === 'drawing');
    expect(drawing.stage?.kind === 'bloom' ? drawing.stage.rule.mode : null).toBe('drawing');
  });
});
