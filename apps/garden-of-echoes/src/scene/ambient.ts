// The ambient motion of the scenes (art-and-theme Req 6.1, 6.2, 6.4, 6.5; design 5b; art-and-motion.md, "Ambient motion
// budget"). One animation clock for every group: it advances by the session delta of each frame, so Pause, a hidden tab and the
// tracking hold stop it, and each group is a sine of it with its own period and phase. Foliage turns about its top edge, grass
// about its foot and the drapes about their top; the two fog sets drift sideways. Nothing here allocates once it is created.
import type { MotionLevel } from 'marrow/core';
import type { ImageMotion } from 'world-view/pixi';

/** The rows of the motion budget a group counts against. */
export type AmbientClass = 'leaves' | 'grass' | 'fog' | 'drapes';

/** One group: a turn (amplitude in radians) or a drift (amplitude in layer units, screen heights), with its period and phase. */
export interface AmbientGroup {
  readonly id: string;
  readonly cls: AmbientClass;
  readonly kind: 'turn' | 'drift';
  readonly amplitude: number;
  readonly periodMs: number;
  readonly phase: number;
}

const DEGREE = Math.PI / 180;

/** The upper limits per scene (art-and-motion.md, "Ambient motion budget"). Rule: change only with the owner's approval. */
export const AMBIENT_BUDGET: Readonly<Record<AmbientClass, number>> = Object.freeze({ leaves: 12, grass: 4, fog: 2, drapes: 4 });

/**
 * Amplitude and speed per motion level (interaction-invariants.md section 8): Gentle halves both, Reduced keeps a quarter of
 * the amplitude, at the Gentle speed. Rule: change only with the owner's approval.
 */
export const AMBIENT_SCALE: Readonly<Record<MotionLevel, { readonly amplitude: number; readonly speed: number }>> = Object.freeze({
  full: { amplitude: 1, speed: 1 },
  gentle: { amplitude: 0.5, speed: 0.5 },
  reduced: { amplitude: 0.25, speed: 0.5 },
});

/** The groups. Amplitudes, periods and phases are tune values. */
export const AMBIENT_GROUPS: readonly AmbientGroup[] = Object.freeze([
  { id: 'foliage-1', cls: 'leaves', kind: 'turn', amplitude: 1.4 * DEGREE, periodMs: 7300, phase: 0 },
  { id: 'foliage-2', cls: 'leaves', kind: 'turn', amplitude: 1.2 * DEGREE, periodMs: 8900, phase: 2.1 },
  { id: 'grass-1', cls: 'grass', kind: 'turn', amplitude: 2 * DEGREE, periodMs: 4700, phase: 0.8 },
  { id: 'grass-2', cls: 'grass', kind: 'turn', amplitude: 2 * DEGREE, periodMs: 5600, phase: 3.4 },
  { id: 'fog-1', cls: 'fog', kind: 'drift', amplitude: 0.035, periodMs: 46000, phase: 0 },
  { id: 'fog-2', cls: 'fog', kind: 'drift', amplitude: 0.03, periodMs: 38000, phase: 2.6 },
  { id: 'hall-drape-left', cls: 'drapes', kind: 'turn', amplitude: 0.7 * DEGREE, periodMs: 11000, phase: 0.4 },
  { id: 'hall-drape-right', cls: 'drapes', kind: 'turn', amplitude: 0.7 * DEGREE, periodMs: 12700, phase: 2.9 },
]);

interface MutableMotion {
  rotation: number;
  shift: number;
}

/** The animation clock and the motion of every group in this frame, written in place. */
export interface Ambient {
  /** The animation time: the session time, scaled by the speed of the motion level of each frame. */
  timeMs: number;
  readonly groups: Readonly<Record<string, ImageMotion>>;
}

export function createAmbient(): Ambient {
  const groups: Record<string, MutableMotion> = {};
  for (const group of AMBIENT_GROUPS) groups[group.id] = { rotation: 0, shift: 0 };
  return { timeMs: 0, groups };
}

/** The value of a group at an animation time, scaled by the motion level's amplitude. */
export function ambientValue(group: AmbientGroup, timeMs: number, motion: MotionLevel): number {
  return group.amplitude * AMBIENT_SCALE[motion].amplitude * Math.sin((2 * Math.PI * timeMs) / group.periodMs + group.phase);
}

/**
 * Advances the clock by a session delta at the speed of the motion level and writes each group's motion. A delta of 0 (Pause,
 * a hidden tab, the tracking hold) leaves the clock where it was, so nothing moves; a new level's amplitude applies at once. The speed scales the delta, not the time, so a change of
 * level never makes the motion jump in phase.
 */
export function stepAmbient(ambient: Ambient, sessionDtMs: number, motion: MotionLevel): void {
  ambient.timeMs += Math.max(0, sessionDtMs) * AMBIENT_SCALE[motion].speed;
  const groups = ambient.groups as Record<string, MutableMotion>;
  for (const group of AMBIENT_GROUPS) {
    const out = groups[group.id];
    if (out === undefined) continue;
    const value = ambientValue(group, ambient.timeMs, motion);
    out.rotation = group.kind === 'turn' ? value : 0;
    out.shift = group.kind === 'drift' ? value : 0;
  }
}
