// The calibration demand of a session (garden-level requirement 11.11, task 13.2). Calibration runs once, before the first
// stage, so its demand is the slots of the stage that needs the most targets at once: the lantern round, with four. The
// whisper stage places two spirits at a time, so it asks for less. Each slot is projected at the rest view, as placeRound
// projects it, so the demand counts the same screen points that the placement will use.
import type { Demand, Vec2 } from 'marrow/core';
import { parallaxMargin, worldToScreen, type ProjectionFrame, type View, type WorldPoint } from 'world-view';

/** The rest view: no travel and no head offset, as placeRound uses it. */
const REST: View = { travel: 0, head: { x: 0, y: 0 } };

/** The demand of `n` targets with radius `r` over these slots, in screen units. Culled slots are left out. */
export function calibrationDemandOf(points: readonly WorldPoint[], n: number, frame: ProjectionFrame, r: number): Demand {
  const slots: Vec2[] = [];
  for (const point of points) {
    const screen = worldToScreen(point, REST, frame);
    if (screen !== null) slots.push(screen);
  }
  return { slots, n, r, m: parallaxMargin(frame.sceneScale, frame.aspect) };
}
