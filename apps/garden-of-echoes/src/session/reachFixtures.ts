// Realistic reach fixtures for the tests of one-wrist and two-wrist play (garden-level 10.1, 10.5; commit A). A fixture is a
// comfort grid filled as calibration fills it (a cell is valid after cellValidSamples samples), with the transform that
// computeComfortTransform gives for those grids, and the mapping of that transform. Nothing here is test-only logic of the
// game: each fixture goes through the calibration's own transform and the placement's own usable test.
import { addSample, computeComfortTransform, createGrid, isSlotUsable, makeMapping, TUNING, type ComfortGrid, type Mapping, type WristId } from 'marrow/core';
import { parallaxMargin, worldToScreen, type ProjectionFrame, type WorldPoint } from 'world-view';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { interactionPoint } from './stageDriver';

/** The play area's aspect and the camera's aspect, as the game uses them. */
export const PLAY_ASPECT = 16 / 9;
export const CAMERA_ASPECT = 4 / 3;
export const PLAY_FRAME: ProjectionFrame = { aspect: PLAY_ASPECT, sceneScale: 1 };
const REST = { travel: 0, head: { x: 0, y: 0 } };
const MARGIN = parallaxMargin(1, PLAY_ASPECT);

/** The comfort grids of the wrists that serve a reach (marrow's grids, keyed by wrist). */
export type WristGrids = Partial<Record<WristId, ComfortGrid>>;

/** A grid whose cells inside the camera box [x0, x1] x [y0, y1] are valid (camera space, 0 to 1). */
export function gridIn(x0: number, x1: number, y0: number, y1: number): ComfortGrid {
  let grid = createGrid(TUNING);
  for (let row = 0; row < TUNING.gridRows; row++) {
    for (let col = 0; col < TUNING.gridCols; col++) {
      const cx = (col + 0.5) / TUNING.gridCols;
      const cy = (row + 0.5) / TUNING.gridRows;
      if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
      for (let i = 0; i < TUNING.cellValidSamples; i++) grid = addSample(grid, { x: cx, y: cy });
    }
  }
  return grid;
}

/** The lantern slots as world points of the interaction layer, in content order. */
export function lanternPoints(): WorldPoint[] {
  return loadLanternGlade(lanternJson).slots.map(interactionPoint);
}

export interface ReachFixture {
  readonly wrists: readonly WristId[];
  readonly grids: WristGrids;
  readonly mapping: Mapping;
  /** The indices of the lantern slots usable with this reach (the placement's own test). */
  readonly usable: readonly number[];
  readonly region: string;
}

/** The transform and the usable lantern slots of a set of grids, as calibration and placement compute them. */
export function fixtureOf(wrists: readonly WristId[], grids: WristGrids, region: string): ReachFixture {
  const transform = computeComfortTransform(grids, CAMERA_ASPECT, PLAY_ASPECT, TUNING);
  const mapping = makeMapping({ playAspect: PLAY_ASPECT, frameAspect: CAMERA_ASPECT, gain: transform.gain, centre: transform.centre });
  const usable: number[] = [];
  lanternPoints().forEach((point, index) => {
    const screen = worldToScreen(point, REST, PLAY_FRAME);
    if (screen !== null && isSlotUsable(screen, grids, mapping, TUNING.hitRadius, MARGIN, TUNING) !== null) usable.push(index);
  });
  return { wrists, grids, mapping, usable, region };
}

/**
 * A one-wrist reach that serves exactly `count` lantern slots. The search runs over small camera boxes in a fixed order, so
 * the same fixture comes out each time. Throws when no box gives that count.
 */
export function oneWristFixture(wrist: WristId, count: number): ReachFixture {
  const found = searchBox(wrist, 0.2, (fixture) => fixture.usable.length === count);
  if (found === null) throw new Error(`no one-wrist box for ${wrist} gives ${count} usable lantern slots`);
  return found;
}

/**
 * The first box, searched in a fixed order, whose fixture passes `accept`. Boxes of the given side are tried. The search
 * covers the camera box, so a fixture is always a reach that calibration could give.
 */
export function searchBox(wrist: WristId, side: number, accept: (fixture: ReachFixture) => boolean): ReachFixture | null {
  for (let x0 = 0.05; x0 <= 0.9; x0 += 0.05) {
    for (let y0 = 0.1; y0 <= 0.7; y0 += 0.1) {
      const grids: WristGrids = { [wrist]: gridIn(x0, x0 + side, y0, y0 + side) };
      const fixture = fixtureOf([wrist], grids, `${wrist} wrist, camera x ${x0.toFixed(2)}-${(x0 + side).toFixed(2)}, y ${y0.toFixed(2)}-${(y0 + side).toFixed(2)}`);
      if (accept(fixture)) return fixture;
    }
  }
  return null;
}

/** The usable slots among `points` for a fixture's reach (the placement's own usable test). */
export function usableAmong(fixture: ReachFixture, points: readonly WorldPoint[], r: number = TUNING.hitRadius): number[] {
  const usable: number[] = [];
  points.forEach((point, index) => {
    const screen = worldToScreen(point, REST, PLAY_FRAME);
    if (screen !== null && isSlotUsable(screen, fixture.grids, fixture.mapping, r, MARGIN, TUNING) !== null) usable.push(index);
  });
  return usable;
}

/** The fixture of a box for one wrist. A mirror image of a box is the same box with x replaced by 1 - x (garden-level 10.1). */
export function boxFixture(wrist: WristId, x0: number, x1: number, y0: number, y1: number): ReachFixture {
  return fixtureOf([wrist], { [wrist]: gridIn(x0, x1, y0, y1) }, `${wrist} wrist, camera x ${x0}-${x1}, y ${y0}-${y1}`);
}
