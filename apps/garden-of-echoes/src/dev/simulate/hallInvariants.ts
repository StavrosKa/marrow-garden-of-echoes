// The invariants of the Echo challenge that the simulator checks (hall-level design 5, requirements 1.5, 4.5, 5.4, 7.6, 7.7, 8.5).
// Each one is a pure function of what the run saw in a step: it returns a violation line, or null when the invariant holds.
// They live in the app, not in marrow/sim, because they name the hall's states and effects, and the package is content-free
// (garden-level design 5.1). runSession feeds the lines to the invariant log of marrow/sim.
import type { RecallWindows } from 'marrow/challenges';
import type { GardenEffect, GardenState, HallRoles } from '../../session/stageDriver';

/** The events of the hall in a list of effects. */
function hallEventsOf(effects: readonly GardenEffect[]) {
  return effects.flatMap((effect) => (effect.kind === 'hall' ? [effect.event] : []));
}

/**
 * No selection is accepted while input is closed (Req 4.5): a step that began outside the player's turn gives no entry and no
 * mistake. `before` is the state at the start of the step. A step in which the turn opens begins outside it, so it is covered.
 */
export function selectionDuringPlayback(before: GardenState, effects: readonly GardenEffect[]): string | null {
  const stage = before.stage;
  if (stage === null || stage.kind !== 'hall' || stage.rule.recall === null || stage.rule.recall.phase === 'yourTurn') return null;
  const judged = hallEventsOf(effects).filter((event) => event.kind === 'entered' || event.kind === 'mistake');
  return judged.length === 0 ? null : `a selection was accepted in phase ${stage.rule.recall.phase}: ${judged.map((event) => event.kind).join(', ')}`;
}

/** The candles and the warmth never fall between two steps (Req 8.5). */
export function hallProgressFell(before: GardenState, after: GardenState): string | null {
  if (before.stage?.kind !== 'hall' || after.stage?.kind !== 'hall') return null;
  const was = before.stage.rule;
  const now = after.stage.rule;
  if (now.litCandles < was.litCandles) return `the lit candles fell from ${was.litCandles} to ${now.litCandles}`;
  if (now.warmth < was.warmth) return `the warmth fell from ${was.warmth} to ${now.warmth}`;
  return null;
}

/** The four hall points are the objects that the placement chose, from placement to the end of the stage (Req 5.4). */
export function hallPointsMoved(placed: HallRoles, now: GardenState): string | null {
  if (now.stage?.kind !== 'hall') return null;
  const roles = now.stage.roles;
  const same = roles.replay === placed.replay && roles.echoes.length === placed.echoes.length && roles.echoes.every((point, index) => point === placed.echoes[index]);
  return same ? null : 'an echo object or the replay target moved from its placed point';
}

/** A round finishes within the bound of the recall primitive: `helpAfter * (length + 1)` mistakes (Req 7.6). */
export function mistakesAboveBound(mistakes: number, windows: RecallWindows, length: number): string | null {
  const bound = windows.helpAfter * (length + 1);
  return mistakes <= bound ? null : `${mistakes} mistakes in a round of ${length} items, above the bound of ${bound}`;
}

/** A requested replay adds no mistake (Req 7.7): the step's events have a playback start and no mistake. */
export function replayCountedAsMistake(effects: readonly GardenEffect[]): string | null {
  const events = hallEventsOf(effects);
  const restarted = events.some((event) => event.kind === 'playbackStarted');
  const mistaken = events.some((event) => event.kind === 'mistake');
  return restarted && mistaken ? 'the replay was counted as a mistake' : null;
}

/** No stage completes in front of the door (Req 1.5): a completion sent there is refused and gives no reward. */
export function completionAtDoor(effects: readonly GardenEffect[]): string | null {
  const rewarded = effects.some((effect) => effect.kind === 'session' && effect.effect.kind === 'rewardStarted');
  const refused = effects.some((effect) => effect.kind === 'session' && effect.effect.kind === 'ignored' && effect.effect.reason === 'phase');
  if (rewarded) return 'a completion was accepted in front of the hall door';
  return refused ? null : 'a completion at the hall door was not refused with the reason phase';
}
