// The keyboard equivalent of the hall's targets in simulated input (hall-level Req 14.3): the arch, the door handle, the three echo objects
// and the replay target each have a button, and holding Enter or Space on it holds the simulated pointer on the target. The
// selection is the usual dwell, so the rules do not change. The names come from the copy and give no hint of the sequence.
import type { PointerInput } from 'marrow/core';
import type { GardenCopyKey } from '../copy/garden';
import type { DrawnTarget } from '../session/stageDriver';
import { ARCH_TARGET_ID, DOOR_TARGET_ID } from '../stages/whisper-hall/rules';

export interface KeyTarget {
  readonly id: string;
  readonly nameKey: GardenCopyKey;
  /** False while the target cannot be selected (the playback, a travel): the button stays, so focus is not lost. */
  readonly active: boolean;
}

const ECHO_NAMES: readonly GardenCopyKey[] = ['hall.keyEchoFirst', 'hall.keyEchoSecond', 'hall.keyEchoThird'];

/** The names of the Bloom controls (bloom-garden Req 10.1, design section 9). */
const BLOOM_NAMES: Readonly<Record<string, GardenCopyKey>> = {
  draw: 'bloom.keyDraw',
  stop: 'bloom.keyStop',
  undo: 'bloom.keyUndo',
  reset: 'bloom.keyReset',
  save: 'bloom.keySave',
  resetKeep: 'bloom.keyKeep',
  resetClear: 'bloom.keyClear',
};

/** The buttons for these targets in a fixed order: the door, the echo objects by their place, then the replay target. */
export function keyTargetsOf(targets: readonly DrawnTarget[]): KeyTarget[] {
  const out: KeyTarget[] = [];
  const door = targets.find((target) => (target.id === ARCH_TARGET_ID || target.id === DOOR_TARGET_ID) && target.centre !== null);
  if (door !== undefined) out.push({ id: door.id, nameKey: door.id === ARCH_TARGET_ID ? 'hall.keyArch' : 'hall.keyDoor', active: door.active });
  for (const target of targets.filter((candidate) => candidate.shape === 'echo' && candidate.centre !== null).sort((a, b) => a.index - b.index)) {
    const nameKey = ECHO_NAMES[target.index];
    if (nameKey !== undefined) out.push({ id: target.id, nameKey, active: target.active });
  }
  const replay = targets.find((target) => target.shape === 'replay' && target.centre !== null);
  if (replay !== undefined) out.push({ id: replay.id, nameKey: 'hall.replay', active: replay.active });
  // The Bloom controls, by their place: Draw or Stop, Undo or "Keep it", Reset, Save or "Clear it" (bloom-garden Req 10.1).
  for (const target of targets.filter((candidate) => candidate.id.startsWith('bloom:') && candidate.centre !== null).sort((a, b) => a.index - b.index)) {
    const nameKey = BLOOM_NAMES[target.shape];
    if (nameKey !== undefined) out.push({ id: target.id, nameKey, active: target.active });
  }
  return out;
}

/** The simulated pointer of a held key: on the centre of the held target, or null when nothing is held or it is not active. */
export function keyPointerOf(targets: readonly DrawnTarget[], heldId: string | null): PointerInput | null {
  if (heldId === null) return null;
  const target = targets.find((candidate) => candidate.id === heldId);
  if (target === undefined || !target.active || target.centre === null) return null;
  return { wrist: 'right', valid: true, pos: target.centre };
}

/** True for the keys that act as a press on a focused button. */
export const isPressKey = (key: string): boolean => key === 'Enter' || key === ' ';
