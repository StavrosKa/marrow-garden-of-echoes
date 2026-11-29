// The tracking hold in the stage driver (garden-level requirements 1.4, 1.5; task 13.3, approved). Over random sequences of
// pointer and hold frames, during a hold no dwell progresses and no lantern lights, whatever the pointer does (interaction-
// invariants.md: the owner is Invalid throughout a hold, so progress is frozen and then cancelled).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dwellView, type PointerInput } from 'marrow/core';
import type { ProjectionFrame } from 'world-view';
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
import { wholeFrameReach } from './wholeFrame';
import { createGarden, drawnTargetsOf, pointersAfterHold, stepGarden, type GardenEnv, type GardenState } from './stageDriver';

const ASPECT = 16 / 9;
const FRAME: ProjectionFrame = { aspect: ASPECT, sceneScale: 1 };
/** One frame is the largest step the clocks allow (maxClockStepMs), so 80 frames reach past the entry title into play. */
const STEP_MS = 100;
/** Each generated case is one run of frames, so the case count stays modest. */
const RUNS = 300;
const SEED = 42;

function envOf(): GardenEnv {
  const reach = wholeFrameReach(ASPECT);
  return {
    content: {
      lantern: loadLanternGlade(lanternJson),
      whisper: loadWhisperGlade(whisperGladeJson),
      placeholders: { 'whisper-hall': loadWhisperHall(whisperHallJson), bloom: loadBloom(bloomJson) },
    },
    reach: { grids: reach.grids, activeWrists: ['right'], mapping: reach.mapping, frame: FRAME },
  };
}

interface Frame {
  readonly valid: boolean;
  readonly hold: boolean;
}

// Half of the frames of a random run are holds, so the session clock advances about half as fast. A run of 200 frames
// reaches play (the entry title takes 4 s of session time) in most cases.
const frames = fc.array(fc.record({ valid: fc.boolean(), hold: fc.boolean() }), { minLength: 120, maxLength: 200 });

describe('a tracking hold freezes the stage (requirements 1.4, 1.5)', () => {
  it('during a hold no dwell progresses and no lantern lights, whatever the pointer does', () => {
    const env = envOf();
    let holdFramesOnTarget = 0;
    fc.assert(
      fc.property(frames, (sequence: Frame[]) => {
        let state: GardenState = createGarden(loadSegments(segmentsJson));
        let first = true;
        for (const { valid, hold } of sequence) {
          const drawn = state.placed === null ? [] : drawnTargetsOf(state, FRAME, state.view.interaction);
          const target = drawn.find((candidate) => candidate.active && candidate.centre !== null);
          const raw: PointerInput[] =
            target?.centre !== undefined && target.centre !== null && valid
              ? [{ wrist: 'right', valid: true, pos: target.centre }]
              : [{ wrist: 'right', valid: false }];
          // The stage gives the dwell the pointers after the hold rule (stageDriver.pointersAfterHold).
          const pointers = pointersAfterHold(raw, hold);
          const before = target === undefined ? 0 : dwellView(state.dwell, target.id).progress;
          const step = stepGarden(env, state, {
            event: first ? { kind: 'startAt', stage: 'lantern-glade' } : null,
            presenceDt: STEP_MS,
            sessionDt: hold ? 0 : STEP_MS,
            motion: 'full',
            suspension: { paused: false, holdActive: hold },
            pointers,
          });
          first = false;
          if (hold) {
            expect(step.effects.some((effect) => effect.kind === 'lanternLit'), 'a lantern lit during a hold').toBe(false);
            if (target !== undefined) {
              const after = dwellView(step.state.dwell, target.id).progress;
              expect(after, 'dwell progress rose during a hold').toBeLessThanOrEqual(before);
              if (valid) holdFramesOnTarget += 1;
            }
          }
          state = step.state;
        }
      }),
      { numRuns: RUNS, seed: SEED },
    );
    // Guards against a pass that never tested anything: some hold frames had a valid pointer over an active target.
    expect(holdFramesOnTarget).toBeGreaterThan(0);
  });
});
