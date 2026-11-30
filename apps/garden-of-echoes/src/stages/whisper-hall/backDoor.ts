// The two doors of the hall as pure functions of the session (hall-level design 2.7; requirements 2.1, 2.3, 3.3, 10.1, 10.3).
// The door in front of the hall opens while the door travel runs, and the back door opens on its own during the reward and the
// garden travel. Each view gives the leaf (0 closed, 1 open), the glow of the doorway (0 dark, 1 bright) and whether the door is
// in the picture at all. In Reduced motion the leaf does not swing: it is shut or open, and only the doorway brightens, so the
// brightening shows the progress (Req 2.3, 10.3).
import type { MotionLevel } from 'marrow/core';
import type { SessionState } from '../../session/machine';
import { ROUTE } from '../../session/stageOrder';
import { APP_SESSION_TUNING } from '../../session/tuning';

export interface DoorView {
  /** Whether the door is in the picture now. */
  readonly visible: boolean;
  /** 0 closed, 1 open. */
  readonly leaf: number;
  /** The brightness of the doorway, 0 to 1. */
  readonly glow: number;
}

/** The glow of the back doorway while the door is shut: the forest outside, in cool and faint light (Req 3.3). */
export const DOORWAY_DIM_GLOW = 0.25;

const DOOR_HALL_STEP = ROUTE.findIndex((step) => step.kind === 'travel' && step.journey === 'doorHall');
const DOOR_GARDEN_STEP = ROUTE.findIndex((step) => step.kind === 'travel' && step.journey === 'doorGarden');

const HIDDEN: DoorView = Object.freeze({ visible: false, leaf: 0, glow: 0 });

function clampUnit(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/** A smooth rise from 0 to 1, so a leaf starts and stops gently. */
function smooth(t: number): number {
  const x = clampUnit(t);
  return x * x * (3 - 2 * x);
}

/**
 * The door in front of the hall: shut while the session waits in front of it, open as the door travel runs, and out of the
 * picture once the hall has been entered (Req 2.1).
 */
export function entranceDoorView(session: SessionState, motion: MotionLevel): DoorView {
  if (session.phase === 'AT_DOOR') return { visible: true, leaf: 0, glow: 0 };
  if (session.phase !== 'TRAVELLING' || session.step !== DOOR_HALL_STEP || session.travel === null) return HIDDEN;
  const progress = clampUnit(session.travel.p);
  if (motion === 'reduced') return { visible: true, leaf: 1, glow: progress };
  return { visible: true, leaf: smooth(progress), glow: smooth(progress) };
}

/**
 * The back door of the hall. It is shut, with a faint cool doorway, while the player plays. When the stage completes it opens
 * on its own over the reward, and it is open and bright during the garden travel (Req 10.1). It is in the picture inside the hall.
 */
export function backDoorView(session: SessionState, motion: MotionLevel): DoorView {
  if (session.phase === 'TRAVELLING' && session.step === DOOR_GARDEN_STEP) return { visible: true, leaf: 1, glow: 1 };
  if (session.stage !== 'whisper-hall') return HIDDEN;
  if (session.phase === 'CELEBRATING') {
    const t = clampUnit(1 - session.timerMs / APP_SESSION_TUNING.rewardToTravelMs);
    const glow = DOORWAY_DIM_GLOW + (1 - DOORWAY_DIM_GLOW) * smooth(t);
    return motion === 'reduced' ? { visible: true, leaf: 1, glow } : { visible: true, leaf: smooth(t), glow };
  }
  if (session.phase === 'PLAYING') return { visible: true, leaf: 0, glow: DOORWAY_DIM_GLOW };
  return HIDDEN;
}
