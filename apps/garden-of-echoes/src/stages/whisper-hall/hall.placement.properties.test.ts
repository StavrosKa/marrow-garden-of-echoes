// The placement of the Echo challenge from random reaches (hall-level requirements 5.1, 5.3). A reach is a box of the camera
// that calibration could fill, through the calibration's own transform (session/reachFixtures.ts). For each reach, the four
// targets (three echo objects and the replay target) are placed from the authored candidates, and the placement must give
// four distinct points that all lie on the reachable region with the parallax margin, or say that no placement exists.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createHelp, isSlotUsable, TUNING } from 'marrow/core';
import { ATTENTION_TUNING } from 'marrow/challenges';
import { parallaxMargin, worldToScreen } from 'world-view';
import { loadSegments } from '../../journeys/journeys';
import segmentsJson from '../../journeys/segments.json';
import { fixtureOf, gridIn, PLAY_ASPECT, PLAY_FRAME } from '../../session/reachFixtures';
import { placeholderLayerOf, placeholderPointOf } from '../../session/stageDriver';
import { placeRound } from '../shared/placeRound';
import shipped from './content.json';
import { loadWhisperHall } from './content';

const RUNS = 300;
const content = loadWhisperHall(shipped);
const slots = content.echoes.slots.map(placeholderPointOf);
const first = content.echoes.slots[0];
if (first === undefined) throw new Error('the hall has no echo slot');
const layer = placeholderLayerOf(first);
const view = { travel: loadSegments(segmentsJson).doorHall.to, head: { x: 0, y: 0 } };
const margin = parallaxMargin(PLAY_FRAME.sceneScale, PLAY_ASPECT);
const SHOWN = content.echoes.objects.length + 1;

/** A box of the camera, as a fraction of its width and height, from a start and a size. */
const genBox = fc
  .record({
    x0: fc.integer({ min: 0, max: 80 }),
    w: fc.integer({ min: 10, max: 100 }),
    y0: fc.integer({ min: 0, max: 80 }),
    h: fc.integer({ min: 10, max: 100 }),
    wrist: fc.constantFrom('left' as const, 'right' as const),
  })
  .map((box) => ({
    x0: box.x0 / 100,
    x1: Math.min(1, (box.x0 + box.w) / 100),
    y0: box.y0 / 100,
    y1: Math.min(1, (box.y0 + box.h) / 100),
    wrist: box.wrist,
  }));

describe('hall placement properties (hall.placement.properties.test.ts)', () => {
  it('5.1 5.3: for any reach, the four targets are placed at four distinct points on the reachable region, or not at all', () => {
    let placedCount = 0;
    fc.assert(
      fc.property(genBox, (box) => {
        const grids = { [box.wrist]: gridIn(box.x0, box.x1, box.y0, box.y1) };
        const fixture = fixtureOf([box.wrist], grids, 'random box');
        const placed = placeRound({
          worldSlots: slots,
          n: SHOWN,
          help: createHelp(TUNING),
          grids: fixture.grids,
          activeWrists: fixture.wrists,
          mapping: fixture.mapping,
          view,
          frame: PLAY_FRAME,
          layer,
          bandY: ATTENTION_TUNING.restingBandY,
          core: TUNING,
        });
        if (placed.kind !== 'simultaneous') return;
        placedCount += 1;
        const problems: string[] = [];
        if (placed.points.length !== SHOWN) problems.push(`${placed.points.length} points placed, not ${SHOWN}`);
        if (new Set(placed.points).size !== placed.points.length) problems.push('two targets share a point');
        for (const point of placed.points) {
          if (!slots.includes(point)) problems.push('a point is not an authored candidate');
          const screen = worldToScreen(point, { travel: view.travel, head: { x: 0, y: 0 } }, PLAY_FRAME);
          if (screen === null) {
            problems.push('a placed point is culled');
            continue;
          }
          if (isSlotUsable(screen, fixture.grids, fixture.mapping, placed.snapshot.radius, margin, TUNING) === null) {
            problems.push(`a point at (${screen.x.toFixed(2)}, ${screen.y.toFixed(2)}) is not on the reachable region`);
          }
        }
        expect(problems.slice(0, 5)).toEqual([]);
      }),
      { numRuns: RUNS },
    );
    // The reaches that give a placement must not be none: a generator that never placed would pass the check above.
    expect(placedCount).toBeGreaterThan(0);
  });

  it('5.3: a reach with no comfortable cell places nothing', () => {
    const fixture = fixtureOf(['right'], { right: gridIn(2, 3, 2, 3) }, 'no cell');
    const placed = placeRound({
      worldSlots: slots,
      n: SHOWN,
      help: createHelp(TUNING),
      grids: fixture.grids,
      activeWrists: fixture.wrists,
      mapping: fixture.mapping,
      view,
      frame: PLAY_FRAME,
      layer,
      bandY: ATTENTION_TUNING.restingBandY,
      core: TUNING,
    });
    expect(placed.kind).toBe('none');
  });
});
