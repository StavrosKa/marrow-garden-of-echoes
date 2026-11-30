// The two doors of the hall as pure functions of the session (hall-level requirements 2.1, 2.3, 3.3, 10.1, 10.3).
import { TUNING } from 'marrow/core';
import type { MotionLevel } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { loadSegments } from '../../journeys/journeys';
import segmentsJson from '../../journeys/segments.json';
import { createSession, stepSession, type SessionState } from '../../session/machine';
import { APP_SESSION_TUNING } from '../../session/tuning';
import { backDoorView, DOORWAY_DIM_GLOW, entranceDoorView } from './backDoor';

const segments = loadSegments(segmentsJson);
const quiet = { paused: false, holdActive: false };
const frame = (motion: MotionLevel) => ({ dtMs: TUNING.maxClockStepMs, motion, suspension: quiet });

/** The sessions of the route from the door to Bloom, frame by frame, with the event that moved each. */
function route(motion: MotionLevel): SessionState[] {
  const input = frame(motion);
  let state = stepSession(createSession(segments), { kind: 'startAt', stage: 'whisper-hall' }, input).state;
  const states: SessionState[] = [state];
  state = stepSession(state, { kind: 'doorOpened' }, input).state;
  states.push(state);
  for (let i = 0; i < 100000 && state.stage !== 'whisper-hall'; i++) {
    state = stepSession(state, null, input).state;
    states.push(state);
  }
  state = stepSession(state, { kind: 'stageCompleted', stage: 'whisper-hall' }, input).state;
  states.push(state);
  for (let i = 0; i < 100000 && state.stage !== 'bloom'; i++) {
    state = stepSession(state, null, input).state;
    states.push(state);
  }
  return states;
}

describe('the door in front of the hall (backDoor.ts, entranceDoorView)', () => {
  it('2.1: it is shut while the session waits in front of it', () => {
    const waiting = route('full')[0] as SessionState;
    expect(waiting.phase).toBe('AT_DOOR');
    expect(entranceDoorView(waiting, 'full')).toEqual({ visible: true, leaf: 0, glow: 0 });
  });

  it('2.1: the leaf swings open with the door travel, never back, and is out of the picture once the hall is entered', () => {
    for (const motion of ['full', 'gentle'] as const) {
      const states = route(motion);
      const travelling = states.filter((state) => state.phase === 'TRAVELLING' && state.stage === null && state.done.length === 0);
      expect(travelling.length).toBeGreaterThan(1);
      const leaves = travelling.map((state) => entranceDoorView(state, motion).leaf);
      for (let i = 1; i < leaves.length; i++) expect(leaves[i] as number).toBeGreaterThanOrEqual(leaves[i - 1] as number);
      expect(leaves[0]).toBe(0);
      expect(leaves[leaves.length - 1] as number).toBeGreaterThan(0.9);
      const inside = states.find((state) => state.stage === 'whisper-hall') as SessionState;
      expect(entranceDoorView(inside, motion).visible).toBe(false);
    }
  });

  it('2.3: in Reduced motion the leaf is open from the start of the door travel, and only the doorway brightens with the progress', () => {
    const states = route('reduced').filter((state) => state.phase === 'TRAVELLING' && state.step === route('reduced')[1]?.step);
    expect(states.length).toBeGreaterThan(0);
    const views = states.map((state) => entranceDoorView(state, 'reduced'));
    expect(views.every((view) => view.leaf === 1)).toBe(true);
    for (let i = 1; i < views.length; i++) expect((views[i] as { glow: number }).glow).toBeGreaterThanOrEqual((views[i - 1] as { glow: number }).glow);
    expect(views[views.length - 1]?.glow as number).toBeGreaterThan(0.9);
  });
});

describe('the back door of the hall (backDoor.ts, backDoorView)', () => {
  it('3.3: it is shut, with a faint doorway, while the player plays the hall', () => {
    for (const motion of ['full', 'gentle', 'reduced'] as const) {
      const playing = route(motion).find((state) => state.phase === 'PLAYING' && state.stage === 'whisper-hall') as SessionState;
      expect(backDoorView(playing, motion)).toEqual({ visible: true, leaf: 0, glow: DOORWAY_DIM_GLOW });
    }
  });

  it('10.1: it opens during the reward after the last round, with no selection, and is open and bright during the garden travel', () => {
    for (const motion of ['full', 'gentle'] as const) {
      const states = route(motion);
      const celebrating = states.filter((state) => state.phase === 'CELEBRATING');
      expect(celebrating.length).toBeGreaterThan(1);
      const leaves = celebrating.map((state) => backDoorView(state, motion).leaf);
      for (let i = 1; i < leaves.length; i++) expect(leaves[i] as number).toBeGreaterThanOrEqual(leaves[i - 1] as number);
      expect(leaves[0] as number).toBeLessThan(0.2);
      expect(leaves[leaves.length - 1] as number).toBeGreaterThan(0.8);
      const garden = states.filter((state) => state.phase === 'TRAVELLING' && state.done.includes('whisper-hall'));
      expect(garden.length).toBeGreaterThan(0);
      for (const state of garden) expect(backDoorView(state, motion)).toEqual({ visible: true, leaf: 1, glow: 1 });
    }
  });

  it('10.3: in Reduced motion the leaf opens at once at the reward and only the doorway brightens', () => {
    const celebrating = route('reduced').filter((state) => state.phase === 'CELEBRATING');
    const views = celebrating.map((state) => backDoorView(state, 'reduced'));
    expect(views.every((view) => view.leaf === 1)).toBe(true);
    expect(views[0]?.glow as number).toBeLessThan(0.5);
    expect(views[views.length - 1]?.glow as number).toBeGreaterThan(0.8);
  });

  it('3.3: it is out of the picture outside the hall and the garden travel, and nothing is open before the reward', () => {
    const states = route('full');
    const door = states.find((state) => state.phase === 'AT_DOOR') as SessionState;
    expect(backDoorView(door, 'full').visible).toBe(false);
    expect(backDoorView(createSession(segments), 'full').visible).toBe(false);
    const bloom = states[states.length - 1] as SessionState;
    expect(backDoorView(bloom, 'full').visible).toBe(false);
    // The timer of the reward is the length of the opening.
    expect(APP_SESSION_TUNING.rewardToTravelMs).toBeGreaterThan(0);
  });
});
