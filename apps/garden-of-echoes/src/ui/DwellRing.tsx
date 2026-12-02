// The dwell ring: a ring of light around a target that fills with the dwell progress (garden-level requirement 17.15,
// art-and-motion.md "The interface is part of the costume"). It is a DOM SVG layered over the play area, positioned from the
// same drawn centre as the target's DOM marker, so it follows the target and the head view offset. It is decoration for a
// sighted player only (aria-hidden), it has no text, and it never takes the pointer. It draws nothing that changes the hit
// area or the dwell: the ring reads the dwell state and writes nothing back.
import type { ReactElement } from 'react';
import type { DwellState, Vec2 } from 'marrow/core';
import { dwellView } from 'marrow/core';
import { FLAME_RING_THICKNESS, flameRingOf } from './flameRing';
import type { DrawnTarget } from '../session/stageDriver';
/** The space around a target's drawn radius that the ring keeps, in play-area height units. */
export const RING_MARGIN = 0.01;
/**
 * The ring's circle in its 100-unit box: a stroke of FLAME_RING_THICKNESS of the outer radius (6), centred at radius 47, so the
 * stroke's outer edge is the box edge and the ring is as thick as the camera layer's ring.
 */
const VIEW = 100;
const CENTRE = 50;
const STROKE = FLAME_RING_THICKNESS * CENTRE;
const RING_RADIUS = CENTRE - STROKE / 2;
const PERCENT = 100;
const TWICE = 2;
const CENTRED = 'translate(-50%, -50%)';
/** A ring to draw: the target it belongs to, its drawn centre and radius, and its progress from 0 to 1. */
export interface DwellRingSpec {
  readonly id: string;
  readonly centre: Vec2;
  readonly radius: number;
  readonly progress: number;
}
/**
 * The rings of this frame: one for each target that a pointer is holding now. A hold that is outside or invalid this frame
 * has no ring, because its progress is frozen and the player's hand is not on the target (requirement 17.7, 17.8). A target
 * with no drawn centre (culled) has no ring, as it has no marker.
 */
export function dwellRingsOf(dwell: DwellState, targets: readonly DrawnTarget[]): DwellRingSpec[] {
  const rings: DwellRingSpec[] = [];
  for (const target of targets) {
    if (target.centre === null) continue;
    const record = dwell.targets.find((candidate) => candidate.targetId === target.id);
    if (record === undefined || record.owner === null) continue;
    if (record.outsideMs > 0 || record.invalidMs > 0) continue;
    const { progress } = dwellView(dwell, target.id);
    rings.push({ id: target.id, centre: target.centre, radius: target.radius, progress: Math.min(1, Math.max(0, progress)) });
  }
  return rings;
}
export interface DwellRingProps extends DwellRingSpec {
  /** Width over height of the play area, as the markers use. */
  readonly aspect: number;
}
export function DwellRing({ id, centre, radius, progress, aspect }: DwellRingProps): ReactElement {
  const outer = radius + RING_MARGIN;
  // The flame ring's look (art-and-theme Req 5.7): the same track and arc colours as the camera layer's ring.
  const flame = flameRingOf(progress);
  const circle = { cx: CENTRE, cy: CENTRE, r: RING_RADIUS, fill: 'none', strokeWidth: STROKE };
  return (
    <svg
      data-dwell-ring={id}
      data-progress={progress}
      aria-hidden="true"
      focusable="false"
      className="garden-dwell-ring"
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      style={{
        position: 'absolute',
        left: `${(centre.x / aspect) * PERCENT}%`,
        top: `${centre.y * PERCENT}%`,
        width: `${(outer * TWICE * PERCENT) / aspect}%`,
        height: `${outer * TWICE * PERCENT}%`,
        transform: CENTRED,
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      <circle {...circle} stroke={flame.track} />
      <circle
        {...circle}
        pathLength={1}
        stroke={flame.arc}
        strokeDasharray={1}
        strokeDashoffset={1 - progress}
        strokeLinecap="butt"
        transform={`rotate(-90 ${CENTRE} ${CENTRE})`}
      />
    </svg>
  );
}
