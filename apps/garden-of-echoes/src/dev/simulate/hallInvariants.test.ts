// The invariants of the Echo challenge that the simulator checks (hall-level design 5). Each function must return null for a
// step that keeps the rule and a line for a deliberate violation, so a simulator that never reported would not pass.
import { describe, expect, it } from 'vitest';
import { recallWindowsFor } from 'marrow/challenges';
import type { GardenEffect, GardenState, HallRoles } from '../../session/stageDriver';
import type { HallEvent } from '../../stages/whisper-hall/rules';
import {
  completionAtDoor,
  hallPointsMoved,
  hallProgressFell,
  mistakesAboveBound,
  replayCountedAsMistake,
  selectionDuringPlayback,
} from './hallInvariants';

/** A garden state with a hall stage in the given phase, with only the fields the invariants read. */
function hallState(over: { phase: string; litCandles?: number; warmth?: number; roles?: HallRoles }): GardenState {
  const roles: HallRoles = over.roles ?? { echoes: [], replay: { x: 0, y: 0, depth: 1, anchor: 0, factor: 1 } };
  return {
    stage: {
      kind: 'hall',
      id: 'whisper-hall',
      round: 1,
      roles,
      rule: { recall: { phase: over.phase }, litCandles: over.litCandles ?? 0, warmth: over.warmth ?? 0 },
    },
  } as unknown as GardenState;
}

const hall = (event: HallEvent): GardenEffect => ({ kind: 'hall', event });
const session = (effect: Extract<GardenEffect, { kind: 'session' }>['effect']): GardenEffect => ({ kind: 'session', effect });

describe('the hall invariants of the simulator (hallInvariants.ts)', () => {
  it('4.5: an entry or a mistake in a step that began outside the turn is a violation, and one that began in the turn is not', () => {
    const entered = hall({ kind: 'entered', index: 0, itemId: 'echo-0' });
    const mistake = hall({ kind: 'mistake', expected: 'echo-0', chosen: 'echo-1', count: 1, offerHelp: false });
    for (const phase of ['leadIn', 'playback']) {
      expect(selectionDuringPlayback(hallState({ phase }), [entered])).toContain(`phase ${phase}`);
      expect(selectionDuringPlayback(hallState({ phase }), [mistake])).not.toBeNull();
    }
    expect(selectionDuringPlayback(hallState({ phase: 'yourTurn' }), [entered, mistake])).toBeNull();
    expect(selectionDuringPlayback(hallState({ phase: 'playback' }), [hall({ kind: 'itemPlayed', index: 0, itemId: 'echo-0' })])).toBeNull();
    expect(selectionDuringPlayback({ stage: null } as unknown as GardenState, [entered])).toBeNull();
  });

  it('8.5: a fall of the lit candles or of the warmth is a violation, and a rise or no change is not', () => {
    const before = hallState({ phase: 'yourTurn', litCandles: 3, warmth: 0.5 });
    expect(hallProgressFell(before, hallState({ phase: 'yourTurn', litCandles: 2, warmth: 0.5 }))).toContain('lit candles fell');
    expect(hallProgressFell(before, hallState({ phase: 'yourTurn', litCandles: 3, warmth: 0.4 }))).toContain('warmth fell');
    expect(hallProgressFell(before, hallState({ phase: 'yourTurn', litCandles: 6, warmth: 1 }))).toBeNull();
    expect(hallProgressFell(before, before)).toBeNull();
  });

  it('5.4: a moved echo object or replay target is a violation, and the same objects are not', () => {
    const point = (x: number) => ({ x, y: 0, depth: 1, anchor: 0, factor: 1 });
    const placed: HallRoles = { echoes: [point(1), point(2), point(3)], replay: point(4) };
    expect(hallPointsMoved(placed, hallState({ phase: 'yourTurn', roles: placed }))).toBeNull();
    expect(hallPointsMoved(placed, hallState({ phase: 'yourTurn', roles: { ...placed, echoes: [point(1), point(2), point(3)] } }))).not.toBeNull();
    expect(hallPointsMoved(placed, hallState({ phase: 'yourTurn', roles: { ...placed, replay: point(4) } }))).not.toBeNull();
  });

  it('7.6: a round with more mistakes than helpAfter * (length + 1) is a violation', () => {
    const windows = recallWindowsFor('full');
    const bound = windows.helpAfter * (3 + 1);
    expect(mistakesAboveBound(bound, windows, 3)).toBeNull();
    expect(mistakesAboveBound(bound + 1, windows, 3)).toContain(`bound of ${bound}`);
    expect(mistakesAboveBound(0, windows, 2)).toBeNull();
  });

  it('7.7: a step that restarts the playback and also counts a mistake is a violation when it was a replay', () => {
    const restart = hall({ kind: 'playbackStarted', attempt: 2, hint: false });
    const mistake = hall({ kind: 'mistake', expected: 'echo-0', chosen: 'echo-1', count: 1, offerHelp: false });
    expect(replayCountedAsMistake([restart])).toBeNull();
    expect(replayCountedAsMistake([mistake, restart])).not.toBeNull();
    expect(replayCountedAsMistake([])).toBeNull();
  });

  it('1.5: a completion in front of the door must be refused with the reason phase, and a reward is a violation', () => {
    expect(completionAtDoor([session({ kind: 'ignored', reason: 'phase' })])).toBeNull();
    expect(completionAtDoor([session({ kind: 'rewardStarted', stage: 'whisper-hall' })])).toContain('accepted');
    expect(completionAtDoor([])).toContain('not refused');
    expect(completionAtDoor([session({ kind: 'ignored', reason: 'suspended' })])).toContain('not refused');
  });
});
