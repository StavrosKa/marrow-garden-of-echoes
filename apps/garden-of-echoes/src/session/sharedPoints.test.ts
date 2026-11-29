// No two targets shown at the same time share a point, and a lantern that reuses a point waits until the hand has left it
// (garden-level 10.1, 10.5, 4.1; commit A). Each case runs the real stage driver with a hand that dwells on the active target,
// for the left wrist, the right wrist and both hands.
import { describe, expect, it } from 'vitest';
import type { PointerInput, WristId } from 'marrow/core';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import whisperHallJson from '../stages/whisper-hall/content.json';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { oneWristFixture, PLAY_FRAME, type ReachFixture, type WristGrids } from './reachFixtures';
import { createGarden, drawnTargetsOf, stepGarden, type GardenEnv, type GardenState } from './stageDriver';

const FRAME_MS = 100;
const MAX_FRAMES = 1500;
const HOLD_FRAMES = 150;

/** The stage environment for one reach: the lantern round plays on this reach. */
function envFor(grids: WristGrids, activeWrists: WristId[], fixture: ReachFixture): GardenEnv {
  return {
    content: {
      lantern: loadLanternGlade(lanternJson),
      whisper: loadWhisperGlade(whisperGladeJson),
      placeholders: { 'whisper-hall': loadWhisperHall(whisperHallJson), bloom: loadBloom(bloomJson) },
    },
    reach: { grids, activeWrists, mapping: fixture.mapping, frame: PLAY_FRAME },
  };
}

interface Run {
  readonly state: GardenState;
  /** Frames in which two drawn targets shared a point. */
  readonly sharedFrames: number;
  /** The lanterns lit, in order. */
  readonly lit: number[];
  /** Per frame, the lantern ids that were active. */
  readonly activeSeen: string[][];
  readonly frames: number;
}

/**
 * Plays the lantern round. The hand dwells on the active target; when none is active, the hand is out of the play area.
 * The hook `pointersFor` gives each frame's pointers from what is drawn, so a test can hold the hand still.
 */
function play(env: GardenEnv, wrist: WristId, pointersFor?: (frame: number, drawn: ReturnType<typeof drawnTargetsOf>) => PointerInput[], stopAfter?: (lit: number[]) => boolean): Run {
  let state = createGarden(loadSegments(segmentsJson));
  let first = true;
  let sharedFrames = 0;
  const lit: number[] = [];
  const activeSeen: string[][] = [];
  let frame = 0;
  for (; frame < MAX_FRAMES; frame++) {
    const drawn = state.placed === null ? [] : drawnTargetsOf(state, PLAY_FRAME, state.view.interaction);
    const shown = drawn.filter((target) => target.centre !== null);
    const keys = new Set(shown.map((target) => `${target.centre?.x.toFixed(6)},${target.centre?.y.toFixed(6)}`));
    if (keys.size !== shown.length) sharedFrames += 1;
    activeSeen.push(shown.filter((target) => target.active).map((target) => target.id));
    const active = shown.find((target) => target.active);
    const pointers: PointerInput[] =
      pointersFor !== undefined
        ? pointersFor(frame, drawn)
        : active?.centre !== undefined && active.centre !== null
          ? [{ wrist, valid: true, pos: active.centre }]
          : [{ wrist, valid: false }];
    const step = stepGarden(env, state, {
      event: first ? { kind: 'startAt', stage: 'lantern-glade' } : null,
      presenceDt: FRAME_MS,
      sessionDt: FRAME_MS,
      motion: 'full',
      suspension: { paused: false, holdActive: false },
      pointers,
    });
    first = false;
    for (const effect of step.effects) if (effect.kind === 'lanternLit') lit.push(effect.index);
    state = step.state;
    if (stopAfter?.(lit) === true) break;
    if (state.session.phase !== 'PLAYING' && state.session.phase !== 'ENTERING' && lit.length >= 4) break;
  }
  return { state, sharedFrames, lit, activeSeen, frames: frame };
}

describe('no two shown targets share a point, and a reused point waits for the hand to leave (commit A)', () => {
  for (const wrist of ['left', 'right'] as const) {
    it(`${wrist} wrist alone, one usable slot: four lanterns light in order and no frame shows two targets on one point`, () => {
      const fixture = oneWristFixture(wrist, 1);
      const env = envFor(fixture.grids, [wrist], fixture);
      const run = play(env, wrist);
      expect(run.sharedFrames, `${fixture.region}: frames with two targets on one point`).toBe(0);
      expect(run.lit).toEqual([0, 1, 2, 3]);
    });

    it(`${wrist} wrist alone, two usable slots: four lanterns light in order and no frame shows two targets on one point`, () => {
      const fixture = oneWristFixture(wrist, 2);
      const env = envFor(fixture.grids, [wrist], fixture);
      const run = play(env, wrist);
      expect(run.sharedFrames, `${fixture.region}: frames with two targets on one point`).toBe(0);
      expect(run.lit).toEqual([0, 1, 2, 3]);
    });

    it(`${wrist} wrist alone: a hand that stays on the lit lantern does not light the next one`, () => {
      const fixture = oneWristFixture(wrist, 1);
      const env = envFor(fixture.grids, [wrist], fixture);
      // Dwell until the first lantern lights, then keep the hand still on its point for HOLD_FRAMES.
      const first = play(env, wrist, undefined, (lit) => lit.length >= 1);
      const litPoint = first.state.placed?.points[0];
      expect(litPoint).toBeDefined();
      // The point of the lit lantern: the drawn target at that point (the next lantern shares it, so it may be the one drawn).
      const onPoint = drawnTargetsOf(first.state, PLAY_FRAME, first.state.view.interaction).find((t) => t.centre !== null);
      const centre = onPoint?.centre ?? null;
      expect(centre, 'the lit lantern has a centre').not.toBeNull();
      // The hand stays on that point for HOLD_FRAMES frames, through the lighting of the first lantern.
      let heldFrames = 0;
      const held = play(
        env,
        wrist,
        () => {
          heldFrames += 1;
          return centre === null ? [] : [{ wrist, valid: true, pos: centre }];
        },
        () => heldFrames >= HOLD_FRAMES,
      );
      expect(held.lit[0], 'the first lantern lit').toBe(0);
      expect(held.activeSeen.some((ids) => ids.includes('lantern-1')), 'lantern 1 active while the hand stayed on the point').toBe(false);
    });
  }

  it('both hands, one usable slot on each wrist: four lanterns light in order and no frame shows two targets on one point', () => {
    const right = oneWristFixture('right', 1);
    const left = oneWristFixture('left', 1);
    const grids: WristGrids = { left: left.grids.left, right: right.grids.right };
    const env = envFor(grids, ['left', 'right'], right);
    const run = play(env, 'right');
    expect(run.sharedFrames).toBe(0);
    expect(run.lit).toEqual([0, 1, 2, 3]);
  });
});
