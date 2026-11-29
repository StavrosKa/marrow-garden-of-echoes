// Placement from the calibrated reach (garden-level requirements 10.1, 10.2, 10.3, 10.6; task 13.2). The grids here are built
// from samples, as calibration builds them: a cell is valid after cellValidSamples samples in it. The mapping mirrors the
// camera's x, so a grid valid on the camera's left half reaches the screen's right half (headView.ts, mapping.ts).
import { describe, expect, it } from 'vitest';
import { addSample, createGrid, createHelp, makeMapping, TUNING, type ComfortGrid, type Mapping, type Vec2 } from 'marrow/core';
import { worldToScreen, type ProjectionFrame, type View, type WorldPoint } from 'world-view';
import { interactionPoint } from '../../session/stageDriver';
import { loadLanternGlade } from '../lantern-glade/content';
import lanternJson from '../lantern-glade/content.json';
import { placeRound, type PlacedRound } from './placeRound';
import { loadSegments } from '../../journeys/journeys';
import segmentsJson from '../../journeys/segments.json';
import { createGarden, stepGarden, type GardenEnv } from '../../session/stageDriver';
import { loadWhisperGlade } from '../whisper-glade/content';
import whisperGladeJson from '../whisper-glade/content.json';
import { loadWhisperHall } from '../whisper-hall/content';
import whisperHallJson from '../whisper-hall/content.json';
import { loadBloom } from '../bloom/content';
import bloomJson from '../bloom/content.json';

const ASPECT = 16 / 9;
const FRAME: ProjectionFrame = { aspect: ASPECT, sceneScale: 1 };
const REST: View = { travel: 0, head: { x: 0, y: 0 } };
const MAPPING: Mapping = makeMapping({ playAspect: ASPECT, frameAspect: ASPECT, gain: 1, centre: { x: ASPECT / 2, y: 0.5 } });

/** A grid with every cell in `valid` filled with enough samples to be valid. The cells are chosen by camera position. */
function gridValidWhere(valid: (centre: Vec2) => boolean): ComfortGrid {
  let grid = createGrid(TUNING);
  for (let row = 0; row < TUNING.gridRows; row++) {
    for (let col = 0; col < TUNING.gridCols; col++) {
      const centre = { x: (col + 0.5) / TUNING.gridCols, y: (row + 0.5) / TUNING.gridRows };
      if (!valid(centre)) continue;
      for (let i = 0; i < TUNING.cellValidSamples; i++) grid = addSample(grid, centre);
    }
  }
  return grid;
}

/** The lantern round's slots, as the stage places them: the interaction layer's points. */
function lanternPoints(): WorldPoint[] {
  return loadLanternGlade(lanternJson).slots.map(interactionPoint);
}

/** Places the lantern round with the given grid for the right wrist. */
function placeWith(grid: ComfortGrid): PlacedRound {
  const points = lanternPoints();
  const first = points[0];
  if (first === undefined) throw new Error('the lantern content has no slots');
  const layer = { depth: first.depth, anchor: first.anchor, factor: first.factor };
  return placeRound({
    worldSlots: points,
    n: 4,
    help: createHelp(TUNING),
    grids: { right: grid },
    activeWrists: ['right'],
    mapping: MAPPING,
    view: REST,
    frame: FRAME,
    layer,
    bandY: 0.75,
    core: TUNING,
  });
}

/** The screen position of a placed point at the rest view, the same projection the placement uses. */
function screenOf(point: WorldPoint): Vec2 {
  const screen = worldToScreen(point, REST, FRAME);
  if (screen === null) throw new Error('a placed point is culled');
  return screen;
}

describe('the calibrated reach places the targets (requirements 10.1, 10.2, 10.6)', () => {
  it('10.1: a calibrated grid valid only on the camera\'s left half places every target on the screen\'s right half, through the mirrored mapping', () => {
    const placed = placeWith(gridValidWhere((centre) => centre.x < 0.5));
    expect(placed.kind).not.toBe('none');
    expect(placed.points.length).toBe(4);
    for (const point of placed.points) {
      const at = screenOf(point);
      expect(at.x, `target at x ${at.x}`).toBeGreaterThan(ASPECT / 2);
    }
  });

  it('10.2: every placed centre lies inside the play area, or the calibrated mapping is reported', () => {
    const placed = placeWith(gridValidWhere((centre) => centre.x < 0.5));
    for (const point of placed.points) {
      const at = screenOf(point);
      const inside = at.x >= 0 && at.x <= ASPECT && at.y >= 0 && at.y <= 1;
      expect(inside, `centre (${at.x}, ${at.y}) lies outside the play area (grid valid on camera x < 0.5)`).toBe(true);
    }
  });

  it('10.3 10.5: on a calibrated grid valid everywhere, no slot of the resting band is used', () => {
    const placed = placeWith(gridValidWhere(() => true));
    expect(placed.kind).toBe('simultaneous');
    expect(placed.bandSlotsUsed).toBe(0);
  });

  it('10.6: a calibrated grid valid nowhere gives no usable slot, and the round says so', () => {
    const placed = placeWith(createGrid(TUNING));
    expect(placed.kind).toBe('none');
    expect(placed.points).toEqual([]);
  });

  it('10.6: the stage driver reports no usable slot when the calibrated reach has none, so the App shows the no-usable-slot screen', () => {
    const env: GardenEnv = {
      content: {
        lantern: loadLanternGlade(lanternJson),
        whisper: loadWhisperGlade(whisperGladeJson),
        placeholders: { 'whisper-hall': loadWhisperHall(whisperHallJson), bloom: loadBloom(bloomJson) },
      },
      reach: { grids: { right: createGrid(TUNING) }, activeWrists: ['right'], mapping: MAPPING, frame: FRAME },
    };
    const start = createGarden(loadSegments(segmentsJson));
    const step = stepGarden(env, start, {
      event: { kind: 'startAt', stage: 'lantern-glade' },
      presenceDt: 0,
      sessionDt: 0,
      motion: 'full',
      suspension: { paused: false, holdActive: false },
      pointers: [],
    });
    expect(step.effects.some((effect) => effect.kind === 'noSlot')).toBe(true);
  });
});
