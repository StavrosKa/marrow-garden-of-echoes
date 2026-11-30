// The session machine, unit tests (design 2.6; Req 1.2 to 1.5, 2.2 to 2.7, 9.3, 9.4, 20.2, 20.3). Each test
// reads its numbers from APP_SESSION_TUNING, the world-view TUNING and the segment table, never from literals.
import type { MotionLevel } from 'marrow/core';
import { TUNING as WORLD_TUNING, validateSegment, type SegmentSpec } from 'world-view';
import { describe, expect, it } from 'vitest';
import {
  createSession,
  stepSession,
  targetsActive,
  travelDistanceOf,
  type JourneySegments,
  type SessionEffect,
  type SessionEvent,
  type SessionInput,
  type SessionState,
  type Suspension,
} from './machine';
import { ROUTE, STAGE_IDS, type JourneyId, type StageId } from './stageOrder';
import { TEST_SEGMENTS } from './testSegments';
import { APP_SESSION_TUNING } from './tuning';

const FREE: Suspension = { paused: false, holdActive: false };
const PAUSED: Suspension = { paused: true, holdActive: false };
const HELD: Suspension = { paused: false, holdActive: true };
const BOTH: Suspension = { paused: true, holdActive: true };

const ENTRY = APP_SESSION_TUNING.entryTitleMs;
const REWARD = APP_SESSION_TUNING.rewardToTravelMs;
const DUR = (journey: JourneyId): number => TEST_SEGMENTS[journey].durationMs;

function input(dtMs: number, motion: MotionLevel = 'full', suspension: Suspension = FREE): SessionInput {
  return { dtMs, motion, suspension };
}

function run(state: SessionState, event: SessionEvent | null, i: SessionInput = input(0)): { state: SessionState; effects: readonly SessionEffect[] } {
  return stepSession(state, event, i);
}

const complete = (stage: StageId): SessionEvent => ({ kind: 'stageCompleted', stage });

/** Session in SETUP, with the test segments. */
const fresh = (): SessionState => createSession(TEST_SEGMENTS);

/** The lantern glade in PLAYING: calibrated, then the entry title runs out. */
function lanternPlaying(): SessionState {
  let s = run(fresh(), { kind: 'setupDone' }).state;
  s = run(s, { kind: 'calibrated' }).state;
  return run(s, null, input(ENTRY)).state;
}

/** Lantern complete, and the first travel started at the given motion level. */
function lanternTravelling(motion: MotionLevel): SessionState {
  let s = run(lanternPlaying(), complete('lantern-glade')).state;
  s = run(s, null, input(REWARD, motion)).state;
  return s;
}

const doorHallIndex = (): number => ROUTE.findIndex((step) => step.kind === 'travel' && step.journey === 'doorHall');
const stageIndex = (stage: StageId): number => ROUTE.findIndex((step) => step.kind === 'stage' && step.stage === stage);

describe('session machine (machine.test.ts)', () => {
  it('SETUP moves to CALIBRATING on setupDone', () => {
    const r = run(fresh(), { kind: 'setupDone' });
    expect(r.state.phase).toBe('CALIBRATING');
    expect(r.effects).toEqual([]);
  });

  it('calibrated enters lantern-glade with the Lantern Garden title', () => {
    const calibrating = run(fresh(), { kind: 'setupDone' }).state;
    const r = run(calibrating, { kind: 'calibrated' });
    expect(r.state.phase).toBe('ENTERING');
    expect(r.state.stage).toBe('lantern-glade');
    expect(r.state.timerMs).toBe(ENTRY);
    expect(r.effects).toEqual([
      { kind: 'stageActivated', stage: 'lantern-glade' },
      { kind: 'titleShown', title: 'lantern' },
    ]);
  });

  it('startAt skips calibration for each stage id (Req 20.2, 20.3)', () => {
    const expected: Record<StageId, { phase: SessionState['phase']; effects: SessionEffect[] }> = {
      'lantern-glade': {
        phase: 'ENTERING',
        effects: [
          { kind: 'stageActivated', stage: 'lantern-glade' },
          { kind: 'titleShown', title: 'lantern' },
        ],
      },
      'whisper-glade': { phase: 'PLAYING', effects: [{ kind: 'stageActivated', stage: 'whisper-glade' }] },
      // The hall starts in front of its door, with no stage active yet (hall-level Req 13.1).
      'whisper-hall': { phase: 'AT_DOOR', effects: [{ kind: 'doorReached' }] },
      bloom: { phase: 'BLOOM', effects: [{ kind: 'stageActivated', stage: 'bloom' }] },
    };
    for (const stage of STAGE_IDS) {
      const r = run(fresh(), { kind: 'startAt', stage });
      expect(r.state.phase).toBe(expected[stage].phase);
      expect(r.state.stage).toBe(stage === 'whisper-hall' ? null : stage);
      expect(r.state.step).toBe(stage === 'whisper-hall' ? doorHallIndex() : stageIndex(stage));
      expect(r.state.done).toEqual([]);
      expect(r.effects).toEqual(expected[stage].effects);
    }
  });

  it('startAt is accepted in SETUP and CALIBRATING, and ignored after that', () => {
    const calibrating = run(fresh(), { kind: 'setupDone' }).state;
    expect(run(calibrating, { kind: 'startAt', stage: 'whisper-glade' }).state.stage).toBe('whisper-glade');
    const playing = run(fresh(), { kind: 'startAt', stage: 'whisper-glade' }).state;
    const r = run(playing, { kind: 'startAt', stage: 'bloom' });
    expect(r.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    expect(r.state).toEqual(playing);
  });

  it('calibrated and setupDone are ignored outside their phase', () => {
    const r1 = run(fresh(), { kind: 'calibrated' });
    expect(r1.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    expect(r1.state).toEqual(fresh());
    const playing = lanternPlaying();
    const r2 = run(playing, { kind: 'setupDone' });
    expect(r2.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    expect(r2.state).toEqual(playing);
  });

  it('ENTERING lasts entryTitleMs, and then PLAYING starts', () => {
    let s = run(run(fresh(), { kind: 'setupDone' }).state, { kind: 'calibrated' }).state;
    s = run(s, null, input(ENTRY - 1)).state;
    expect(s.phase).toBe('ENTERING');
    const r = run(s, null, input(1));
    expect(r.state.phase).toBe('PLAYING');
    expect(r.state.stage).toBe('lantern-glade');
    expect(r.effects).toEqual([]);
  });

  it('a completion for the active stage in ENTERING is ignored', () => {
    let s = run(run(fresh(), { kind: 'setupDone' }).state, { kind: 'calibrated' }).state;
    const before = s;
    const r = run(s, complete('lantern-glade'));
    expect(r.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    expect(r.state).toEqual(before);
    s = r.state;
    expect(s.phase).toBe('ENTERING');
  });

  it('a completion starts CELEBRATING for rewardToTravelMs, then TRAVELLING', () => {
    const r = run(lanternPlaying(), complete('lantern-glade'));
    expect(r.state.phase).toBe('CELEBRATING');
    expect(r.state.timerMs).toBe(REWARD);
    expect(r.state.done).toEqual(['lantern-glade']);
    expect(r.effects).toEqual([{ kind: 'rewardStarted', stage: 'lantern-glade' }]);

    const almost = run(r.state, null, input(REWARD - 1));
    expect(almost.state.phase).toBe('CELEBRATING');
    expect(almost.state.timerMs).toBe(1);

    const travelling = run(almost.state, null, input(1));
    expect(travelling.state.phase).toBe('TRAVELLING');
    expect(travelling.state.stage).toBeNull();
    expect(travelling.state.step).toBe(1);
    expect(travelling.state.travel?.phase).toBe('travelling');
    expect(travelling.effects).toEqual([{ kind: 'travelStarted', journey: 'journeyA' }]);
  });

  it('the step that ends a celebration adds no time to the travel', () => {
    const r = run(run(lanternPlaying(), complete('lantern-glade')).state, null, input(REWARD + 500));
    expect(r.state.phase).toBe('TRAVELLING');
    expect(r.state.travel?.part?.elapsedMs).toBe(0);
  });

  it('a completion for another stage is ignored with reason stage', () => {
    const playing = lanternPlaying();
    const r = run(playing, complete('whisper-glade'));
    expect(r.effects).toEqual([{ kind: 'ignored', reason: 'stage' }]);
    expect(r.state).toEqual(playing);
  });

  it('a completion for a stage already done is ignored with reason done', () => {
    // startAt resets done, so a random script cannot reach this state. It is built by hand.
    const built: SessionState = { ...fresh(), phase: 'PLAYING', stage: 'lantern-glade', done: ['lantern-glade'], step: 0 };
    const r = run(built, complete('lantern-glade'));
    expect(r.effects).toEqual([{ kind: 'ignored', reason: 'done' }]);
    expect(r.state).toEqual(built);
  });

  it('each suspension flag blocks a completion and leaves the state unchanged (Req 1.4)', () => {
    const playing = lanternPlaying();
    for (const susp of [PAUSED, HELD, BOTH]) {
      const r = run(playing, complete('lantern-glade'), input(0, 'full', susp));
      expect(r.effects).toEqual([{ kind: 'ignored', reason: 'suspended' }]);
      expect(r.state).toEqual(playing);
    }
  });

  it('suspension flags never change the stage (Req 1.5)', () => {
    const playing = run(fresh(), { kind: 'startAt', stage: 'whisper-glade' }).state;
    for (const susp of [PAUSED, HELD, BOTH]) {
      const r = run(playing, null, input(1000, 'full', susp));
      expect(r.state.stage).toBe('whisper-glade');
      expect(r.state.phase).toBe('PLAYING');
    }
  });

  it('paused and held time does not advance entry, celebration or travel', () => {
    // Entry: a pause keeps the timer.
    const entering = run(fresh(), { kind: 'setupDone' }).state;
    const entered = run(entering, { kind: 'calibrated' }).state;
    for (const susp of [PAUSED, HELD]) {
      expect(run(entered, null, input(ENTRY, 'full', susp)).state.timerMs).toBe(ENTRY);
    }
    // Celebration: a hold keeps the timer.
    const celebrating = run(lanternPlaying(), complete('lantern-glade')).state;
    expect(run(celebrating, null, input(REWARD + 500, 'full', HELD)).state.timerMs).toBe(REWARD);
    // Travel: a pause adds no progress; unpaused time then arrives.
    const travelling = lanternTravelling('full');
    const frozen = run(travelling, null, input(DUR('journeyA') + 1000, 'full', PAUSED));
    expect(frozen.state.phase).toBe('TRAVELLING');
    expect(frozen.state.travel?.part?.elapsedMs).toBe(0);
    const arrived = run(frozen.state, null, input(DUR('journeyA') + 1000));
    expect(arrived.state.phase).toBe('PLAYING');
    expect(arrived.state.stage).toBe('whisper-glade');
  });

  it('a dtMs that is not finite or is 0 or less adds no time to ENTERING, CELEBRATING or TRAVELLING', () => {
    const bad = [0, -5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    const entered = run(run(fresh(), { kind: 'setupDone' }).state, { kind: 'calibrated' }).state;
    const celebrating = run(lanternPlaying(), complete('lantern-glade')).state;
    const travelling = lanternTravelling('full');
    for (const dt of bad) {
      expect(run(entered, null, input(dt)).state.timerMs).toBe(ENTRY);
      expect(run(celebrating, null, input(dt)).state.timerMs).toBe(REWARD);
      expect(run(travelling, null, input(dt)).state.travel?.part?.elapsedMs).toBe(0);
    }
  });

  it('the target flag is off during travel and turns on at arrival (Req 2.7)', () => {
    const entering = run(run(fresh(), { kind: 'setupDone' }).state, { kind: 'calibrated' }).state;
    expect(targetsActive(entering)).toBe(false);
    const celebrating = run(lanternPlaying(), complete('lantern-glade')).state;
    expect(targetsActive(celebrating)).toBe(false);
    let s = lanternTravelling('full');
    expect(targetsActive(s)).toBe(false);
    s = run(s, null, input(DUR('journeyA') - 1)).state;
    expect(s.phase).toBe('TRAVELLING');
    expect(targetsActive(s)).toBe(false);
    s = run(s, null, input(1)).state;
    expect(s.phase).toBe('PLAYING');
    expect(targetsActive(s)).toBe(true);
  });

  it('Gentle travel lasts 1.3 times the segment, and Reduced is a 1.5 s cross-fade (Req 2.3, 2.4)', () => {
    // Gentle: the segment duration times the Gentle multiplier.
    const gentleEnd = DUR('journeyA') * WORLD_TUNING.gentleTravelMultiplier;
    let s = lanternTravelling('gentle');
    s = run(s, null, input(gentleEnd - 1, 'gentle')).state;
    expect(s.phase).toBe('TRAVELLING');
    expect(run(s, null, input(1, 'gentle')).state.phase).toBe('PLAYING');

    // Reduced: a cross-fade of crossFadeMs, with no scaling of the segment.
    let r = lanternTravelling('reduced');
    r = run(r, null, input(WORLD_TUNING.crossFadeMs - 1, 'reduced')).state;
    expect(r.phase).toBe('TRAVELLING');
    expect(run(r, null, input(1, 'reduced')).state.phase).toBe('PLAYING');
  });

  it('a change to less motion during travel applies at once, and more motion waits', () => {
    const full = lanternTravelling('full');
    expect(run(full, null, input(0, 'reduced')).state.travel?.level).toBe('reduced');
    const gentle = lanternTravelling('gentle');
    expect(run(gentle, null, input(0, 'full')).state.travel?.level).toBe('gentle');
  });

  /** A session that has played Whisper Glade and journey B and stands in front of the hall door. */
  function atDoor(motion: MotionLevel = 'full'): SessionState {
    let s = run(fresh(), { kind: 'startAt', stage: 'whisper-glade' }).state;
    s = run(s, complete('whisper-glade')).state;
    s = run(s, null, input(REWARD, motion)).state;
    // The journey lasts longer in Gentle motion and is a cross-fade in Reduced, so the frames run until it has arrived.
    for (let i = 0; i < 1000 && s.phase === 'TRAVELLING'; i++) s = run(s, null, input(DUR('journeyB'), motion)).state;
    return s;
  }

  it('journey B stops in front of the hall door (AT_DOOR), and nothing starts the door travel but doorOpened (hall-level Req 1)', () => {
    let s = run(fresh(), { kind: 'startAt', stage: 'whisper-glade' }).state;
    s = run(s, complete('whisper-glade')).state;
    s = run(s, null, input(REWARD)).state;
    expect(s.travel?.segment.from).toBe(TEST_SEGMENTS.journeyB.from);

    // Journey B arrives in front of the door and stops there.
    const arrived = run(s, null, input(DUR('journeyB')));
    expect(arrived.state.phase).toBe('AT_DOOR');
    expect(arrived.state.stage).toBeNull();
    expect(arrived.state.step).toBe(doorHallIndex());
    expect(arrived.state.travel?.phase).toBe('arrived');
    expect(arrived.effects).toEqual([{ kind: 'doorReached' }]);
    expect(targetsActive(arrived.state)).toBe(true);
    expect(arrived.state.done).toEqual(['whisper-glade']);

    // Time adds nothing in AT_DOOR, however long it runs.
    const waited = run(arrived.state, null, input(DUR('doorHall') * 10));
    expect(waited.state).toEqual(arrived.state);
    expect(waited.effects).toEqual([]);
  });

  it('doorOpened starts the door travel and shows the hall title in the same step (hall-level Req 1.5, 2.4)', () => {
    const opened = run(atDoor(), { kind: 'doorOpened' });
    expect(opened.state.phase).toBe('TRAVELLING');
    expect(opened.state.step).toBe(doorHallIndex());
    expect(opened.state.travel?.segment.from).toBe(TEST_SEGMENTS.doorHall.from);
    expect(opened.effects).toEqual([
      { kind: 'travelStarted', journey: 'doorHall' },
      { kind: 'titleShown', title: 'hall' },
    ]);
    expect(targetsActive(opened.state)).toBe(false);
    // A step that makes a transition adds no time.
    expect(opened.state.travel?.part?.elapsedMs ?? 0).toBe(0);
  });

  it('the door travel arrives at the hall, which activates without a title (hall-level Req 2.2)', () => {
    const travelling = run(atDoor(), { kind: 'doorOpened' }).state;
    const hall = run(travelling, null, input(DUR('doorHall')));
    expect(hall.state.phase).toBe('PLAYING');
    expect(hall.state.stage).toBe('whisper-hall');
    expect(hall.effects).toEqual([{ kind: 'stageActivated', stage: 'whisper-hall' }]);
  });

  it('doorOpened is refused outside AT_DOOR and under a suspension flag, and a refusal changes nothing', () => {
    const waiting = atDoor();
    for (const suspension of [PAUSED, HELD, BOTH]) {
      const r = run(waiting, { kind: 'doorOpened' }, input(0, 'full', suspension));
      expect(r.state).toEqual(waiting);
      expect(r.effects).toEqual([{ kind: 'ignored', reason: 'suspended' }]);
    }
    for (const state of [fresh(), lanternPlaying(), run(waiting, { kind: 'doorOpened' }).state]) {
      const r = run(state, { kind: 'doorOpened' });
      expect(r.state.phase).toBe(state.phase);
      expect(r.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    }
  });

  it('no stage completes in AT_DOOR, and nothing is done by waiting there (hall-level Req 1.5)', () => {
    const waiting = atDoor();
    for (const stage of STAGE_IDS) {
      const r = run(waiting, complete(stage));
      expect(r.state).toEqual(waiting);
      expect(r.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    }
  });

  it('a pause or a tracking hold in AT_DOOR changes nothing, and the stop keeps its travel distance', () => {
    const waiting = atDoor();
    for (const suspension of [PAUSED, HELD, BOTH]) {
      expect(run(waiting, null, input(5000, 'full', suspension)).state).toEqual(waiting);
    }
    expect(travelDistanceOf(waiting)).toBe(TEST_SEGMENTS.journeyB.to);
  });

  it('the view distance in front of the door is the start of the door travel, whether the stop was reached by playing or by startAt (hall-level design 7.2)', () => {
    const played = atDoor();
    const shortcut = run(fresh(), { kind: 'startAt', stage: 'whisper-hall' }).state;
    expect(shortcut.travel).toBeNull();
    expect(travelDistanceOf(shortcut)).toBe(TEST_SEGMENTS.doorHall.from);
    expect(travelDistanceOf(played)).toBe(TEST_SEGMENTS.doorHall.from);
    expect(travelDistanceOf(fresh())).toBe(0);
    expect(travelDistanceOf(lanternPlaying())).toBe(0);
  });

  it('bloom-garden 7.2: Bloom reached by startAt stands at the garden threshold arrival, saved or not', () => {
    const bloom = run(fresh(), { kind: 'startAt', stage: 'bloom' }).state;
    expect(bloom.travel).toBeNull();
    expect(travelDistanceOf(bloom)).toBe(TEST_SEGMENTS.doorGarden.to);
    expect(travelDistanceOf(run(bloom, { kind: 'gardenSaved' }).state)).toBe(TEST_SEGMENTS.doorGarden.to);
  });

  it('a gentle and a reduced session stop at the door too', () => {
    for (const motion of ['gentle', 'reduced'] as const) {
      const waiting = atDoor(motion);
      expect(waiting.phase).toBe('AT_DOOR');
      expect(run(waiting, { kind: 'doorOpened' }, input(0, motion)).state.travel?.level).toBe(motion);
    }
  });

  it('bloom-garden 7.2: the first gardenSaved moves BLOOM to SAVED, a second one stays', () => {
    const bloom = run(fresh(), { kind: 'startAt', stage: 'bloom' }).state;
    expect(bloom.phase).toBe('BLOOM');
    const saved = run(bloom, { kind: 'gardenSaved' });
    expect(saved.state.phase).toBe('SAVED');
    expect(saved.state.done).toEqual(['bloom']);
    expect(saved.effects).toEqual([]);
    const again = run(saved.state, { kind: 'gardenSaved' });
    expect(again.state).toEqual(saved.state);
    expect(again.effects).toEqual([]);
  });

  it('bloom-garden 7.3: SAVED keeps bloom and its targets active', () => {
    const saved = run(run(fresh(), { kind: 'startAt', stage: 'bloom' }).state, { kind: 'gardenSaved' }).state;
    expect(saved.stage).toBe('bloom');
    expect(targetsActive(saved)).toBe(true);
  });

  it('bloom-garden 7.4: Bloom never completes by stageCompleted', () => {
    const bloom = run(fresh(), { kind: 'startAt', stage: 'bloom' }).state;
    const r = run(bloom, complete('bloom'));
    expect(r.state).toEqual(bloom);
    expect(r.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
  });

  it('bloom-garden 7.2: gardenSaved outside Bloom is refused', () => {
    for (const s of [fresh(), lanternPlaying(), atDoor('full')]) {
      const r = run(s, { kind: 'gardenSaved' });
      expect(r.state).toEqual(s);
      expect(r.effects).toEqual([{ kind: 'ignored', reason: 'phase' }]);
    }
  });

  it('bloom-garden 7.2: a save during a suspension is still accepted, because the write has happened', () => {
    const bloom = run(fresh(), { kind: 'startAt', stage: 'bloom' }).state;
    const r = stepSession(bloom, { kind: 'gardenSaved' }, { dtMs: 0, motion: 'full', suspension: { paused: true, holdActive: false } });
    expect(r.state.phase).toBe('SAVED');
  });

  it('a scripted run reaches SAVED through all four stages (Req 1.2)', () => {
    const all: SessionEffect[] = [];
    const step = (s: SessionState, event: SessionEvent | null, i: SessionInput): SessionState => {
      const r = run(s, event, i);
      all.push(...r.effects);
      return r.state;
    };
    let s = step(fresh(), { kind: 'setupDone' }, input(0));
    s = step(s, { kind: 'calibrated' }, input(0));
    s = step(s, null, input(ENTRY));
    s = step(s, complete('lantern-glade'), input(0));
    s = step(s, null, input(REWARD));
    s = step(s, null, input(DUR('journeyA')));
    s = step(s, complete('whisper-glade'), input(0));
    s = step(s, null, input(REWARD));
    s = step(s, null, input(DUR('journeyB')));
    expect(s.phase).toBe('AT_DOOR');
    s = step(s, { kind: 'doorOpened' }, input(0));
    s = step(s, null, input(DUR('doorHall')));
    s = step(s, complete('whisper-hall'), input(0));
    s = step(s, null, input(REWARD));
    s = step(s, null, input(DUR('doorGarden')));
    expect(s.phase).toBe('BLOOM');
    s = step(s, { kind: 'gardenSaved' }, input(0));
    expect(s.phase).toBe('SAVED');
    const activated = all.flatMap((e) => (e.kind === 'stageActivated' ? [e.stage] : []));
    expect(activated).toEqual(['lantern-glade', 'whisper-glade', 'whisper-hall', 'bloom']);
    const travels = all.flatMap((e) => (e.kind === 'travelStarted' ? [e.journey] : []));
    expect(travels).toEqual(['journeyA', 'journeyB', 'doorHall', 'doorGarden']);
    expect(all.filter((e) => e.kind === 'ignored')).toEqual([]);
  });

  it('createSession stores the segments and starts in SETUP', () => {
    const s = fresh();
    expect(s.phase).toBe('SETUP');
    expect(s.segments).toEqual(TEST_SEGMENTS);
  });

  it('createSession rejects a segment table with a missing journey', () => {
    const withoutB = Object.fromEntries(Object.entries(TEST_SEGMENTS).filter(([key]) => key !== 'journeyB'));
    expect(() => createSession(withoutB as unknown as JourneySegments)).toThrow(/journeyB/);
  });

  it('createSession rejects a segment that validateSegment rejects', () => {
    const shortJourney: JourneySegments = { ...TEST_SEGMENTS, journeyA: { from: 0, to: 8, durationMs: 1000 } };
    expect(() => createSession(shortJourney)).toThrow(/journeyA/);
    const badDoor: JourneySegments = { ...TEST_SEGMENTS, doorHall: { from: 16, to: 17, durationMs: DUR('doorHall') + 1 } };
    expect(() => createSession(badDoor)).toThrow(/doorHall/);
  });

  it('the test fixture segments pass validateSegment with the world-view TUNING', () => {
    const journeys: JourneyId[] = ['journeyA', 'journeyB', 'doorHall', 'doorGarden'];
    for (const journey of journeys) {
      const kind = journey.startsWith('door') ? 'door' : 'journey';
      const seg = TEST_SEGMENTS[journey];
      const spec: SegmentSpec = { id: journey, kind, from: seg.from, to: seg.to, durationMs: seg.durationMs };
      expect(validateSegment(spec, WORLD_TUNING)).toEqual([]);
    }
  });
});
