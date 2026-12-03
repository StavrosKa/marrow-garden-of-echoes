// Distinct points from realistic reaches (garden-level 10.1, 10.6 as approved, 4.1, 5.1, 8.1; commit B). The slots of the
// lantern and whisper stages sit in the central band, symmetric about the screen centre, so a typical left-hand reach and a
// typical right-hand reach (mirror images) place the same points. Each reach is a comfort grid through the calibration's own
// transform, and each placement goes through the placement's own test.
import { describe, expect, it } from 'vitest';
import { placeTargets, TUNING } from 'marrow/core';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import whisperHallJson from '../stages/whisper-hall/content.json';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { worldToScreen, parallaxMargin, type WorldPoint } from 'world-view';
import { boxFixture, fixtureOf, lanternPoints, PLAY_ASPECT, PLAY_FRAME, searchBox, usableAmong, type ReachFixture, type WristGrids } from './reachFixtures';
import { createGarden, interactionPoint, stepGarden, type GardenEnv } from './stageDriver';
import { TARGET_RADIUS_SCALE } from '../stages/shared/placeRound';

const REST = { travel: 0, head: { x: 0, y: 0 } };
const MARGIN = parallaxMargin(1, PLAY_ASPECT);

/** The screen points of world points at the rest view, in the order given. */
function screenOf(points: readonly WorldPoint[]) {
  return points.map((point) => worldToScreen(point, REST, PLAY_FRAME));
}

/** The placement of `n` targets over `points` through `fixture`, with the placement's own function. */
function placeOf(fixture: ReachFixture, points: readonly WorldPoint[], n: number) {
  const screen = screenOf(points).filter((s): s is NonNullable<typeof s> => s !== null);
  return placeTargets({ slots: screen, n, r: TUNING.hitRadius, m: MARGIN }, fixture.grids, fixture.mapping, TUNING);
}

/** The camera boxes of the typical reaches. A right-hand reach and its mirror (the left-hand reach) differ only by side. */
const RIGHT_BOX = { x0: 0.25, x1: 0.85, y0: 0.2, y1: 0.7 };
const LEFT_BOX = { x0: 1 - RIGHT_BOX.x1, x1: 1 - RIGHT_BOX.x0, y0: RIGHT_BOX.y0, y1: RIGHT_BOX.y1 };

describe('the slots are symmetric and sit in the central band (commit B)', () => {
  // The lanterns follow the owner's layout (2026-12-03), so they are not mirror images; the reach tests below check that a
  // left-hand and a right-hand reach both place all four.
  it('the lantern slots are inside the play area and above the resting band', () => {
    const screen = screenOf(lanternPoints());
    for (const s of screen) {
      expect(s?.x ?? -1).toBeGreaterThan(0);
      expect(s?.x ?? 99).toBeLessThan(PLAY_ASPECT);
      expect((s?.y ?? 2) + TUNING.hitRadius).toBeLessThan(0.75);
    }
  });

  // The spirits take random spots from their candidates (owner's request, 2026-12-03), so only the path options are mirrored.
  it('the whisper path options are symmetric about the centre, and every spirit spot and path option is above the resting band', () => {
    const whisper = loadWhisperGlade(whisperGladeJson);
    const spirits = screenOf(whisper.spiritSlots.map(interactionPoint));
    const paths = screenOf([interactionPoint(whisper.pathSlots.fireflies), interactionPoint(whisper.pathSlots.candles)]);
    const [left, right] = paths;
    expect((left?.x ?? 0) + (right?.x ?? 0)).toBeCloseTo(PLAY_ASPECT, 2);
    for (const s of [...spirits, ...paths]) expect((s?.y ?? 2) + TUNING.hitRadius).toBeLessThan(0.75);
  });
});

describe('the lantern round has four distinct points for a typical one-hand reach, and for both hands', () => {
  it('the right hand alone: four distinct points', () => {
    const fixture = boxFixture('right', RIGHT_BOX.x0, RIGHT_BOX.x1, RIGHT_BOX.y0, RIGHT_BOX.y1);
    const placed = placeOf(fixture, lanternPoints(), 4);
    expect(placed.kind, `${fixture.region}: usable ${fixture.usable.join(',')}`).toBe('simultaneous');
  });

  it('the left hand alone, the mirror of the right hand reach: four distinct points, at the mirrored slots', () => {
    const fixture = boxFixture('left', LEFT_BOX.x0, LEFT_BOX.x1, LEFT_BOX.y0, LEFT_BOX.y1);
    const placed = placeOf(fixture, lanternPoints(), 4);
    expect(placed.kind, `${fixture.region}: usable ${fixture.usable.join(',')}`).toBe('simultaneous');
  });

  it('both hands: four distinct points', () => {
    const right = boxFixture('right', RIGHT_BOX.x0, RIGHT_BOX.x1, RIGHT_BOX.y0, RIGHT_BOX.y1);
    const left = boxFixture('left', LEFT_BOX.x0, LEFT_BOX.x1, LEFT_BOX.y0, LEFT_BOX.y1);
    const grids: WristGrids = { right: right.grids.right, left: left.grids.left };
    // One transform for both wrists, as calibration computes it from both grids.
    const both = fixtureOf(['left', 'right'], grids, 'both hands');
    const placed = placeOf(both, lanternPoints(), 4);
    expect(placed.kind).toBe('simultaneous');
  });
});

describe('the whisper stage needs two distinct points, else the no-usable-slot screen (garden-level 10.6 as approved)', () => {
  const whisper = loadWhisperGlade(whisperGladeJson);
  const spiritPoints = whisper.spiritSlots.map(interactionPoint);
  const pathPoints = [interactionPoint(whisper.pathSlots.fireflies), interactionPoint(whisper.pathSlots.candles)];

  it('a reach that serves both path options and both spirits places them at distinct points', () => {
    const fixture = searchBox('right', 0.5, (f) => usableAmong(f, spiritPoints).length >= 2 && usableAmong(f, pathPoints).length >= 2);
    expect(fixture, 'a reach serving both spirits and both options').not.toBeNull();
    if (fixture === null) return;
    expect(placeOf(fixture, spiritPoints, 2).kind).toBe('simultaneous');
    expect(placeOf(fixture, pathPoints, 2).kind).toBe('simultaneous');
  });

  it('a reach that serves one spirit slot goes to the no-usable-slot screen when the whisper stage starts', () => {
    // The spirits' own hit radius (a quarter of the help radius, owner 2026-12-03) decides which spots a reach serves.
    const fixture = searchBox('right', 0.2, (f) => usableAmong(f, spiritPoints, TUNING.hitRadius * TARGET_RADIUS_SCALE.spirit).length === 1);
    expect(fixture, 'a reach serving one spirit slot').not.toBeNull();
    if (fixture === null) return;
    const env: GardenEnv = {
      content: {
        lantern: loadLanternGlade(lanternJson),
        whisper,
        hall: loadWhisperHall(whisperHallJson), bloom: loadBloom(bloomJson),
      },
      reach: { grids: fixture.grids, activeWrists: ['right'], mapping: fixture.mapping, frame: PLAY_FRAME },
    };
    const started = stepGarden(env, createGarden(loadSegments(segmentsJson)), {
      event: { kind: 'startAt', stage: 'whisper-glade' },
      presenceDt: 0,
      sessionDt: 0,
      motion: 'full',
      suspension: { paused: false, holdActive: false },
      pointers: [],
    });
    expect(started.effects.some((effect) => effect.kind === 'noSlot')).toBe(true);
  });
});
