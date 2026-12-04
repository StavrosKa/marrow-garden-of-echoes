// The layer table and the bands of the hall (hall-level design 2.9; requirements 3.1, 3.5, 3.6, 3.7). The five rows have the same
// depths and factors as the forest, so the world-view checks of journey B and of both doors hold for the hall too. The head
// offsets are scaled to 0.6 before they reach any layer (HALL_TUNING.hallHeadScale), so the walls feel close without a table of
// their own. Every band is a plain placeholder shape drawn in code and requested through its sprite slot (Req 3.7, 15.6).
// The foreground bands stay out of the middle of the frame, where the echo targets and the replay target sit (Req 3.5).
import type { LayerTableEntry } from 'world-view';
import type { LayerBand } from './sceneSetup';
import { INTERACTION_LAYER } from './forestLayers';

/** The hall's layers, farthest first. The two backdrop layers are filled with the dark end of the grey ramp. */
export const HALL_LAYERS: readonly LayerTableEntry[] = Object.freeze([
  { id: 'layer-0', depth: 4000, anchor: 0, backdrop: true, factor: 0, fill: 'grey0' },
  { id: 'layer-1', depth: 600, anchor: 0, backdrop: true, factor: 0.03, fill: 'grey1' },
  { id: 'layer-2', depth: 120, anchor: 0, backdrop: false, factor: 0.1 },
  INTERACTION_LAYER,
  { id: 'layer-4', depth: 18, anchor: 0, backdrop: false, factor: 0.6 },
]);

const BOTTOM = { x: 0.5, y: 1 } as const;
const TOP = { x: 0.5, y: 0 } as const;

/** The back wall covers the frame, cut at the sides, with its bottom at the bottom of the frame. */
const WALL_BAND: LayerBand = {
  name: 'hall-wall',
  placeholder: { slot: 'hall-wall', bounds: { x0: 0, y0: 0, x1: 1, y1: 0.88 } },
  art: { bounds: { x0: -0.05, y0: -0.05, x1: 1.05, y1: 1.05 }, fit: 'cover', anchor: BOTTOM },
};

/** A column as tall as the frame, pinned to one side. */
function columnAt(side: 'left' | 'right'): LayerBand {
  return side === 'left'
    ? {
        name: 'hall-columns',
        placeholder: { slot: 'hall-columns', bounds: { x0: 0.07, y0: 0, x1: 0.12, y1: 0.9 } },
        art: { bounds: { x0: 0.02, y0: -0.03, x1: 0.18, y1: 1.03 }, fit: 'height', anchor: { x: 0.5, y: 0.5 } },
      }
    : {
        name: 'hall-columns',
        placeholder: { slot: 'hall-columns', bounds: { x0: 0.88, y0: 0, x1: 0.93, y1: 0.9 } },
        art: { bounds: { x0: 0.82, y0: -0.03, x1: 0.98, y1: 1.03 }, fit: 'height', anchor: { x: 0.5, y: 0.5 } },
      };
}

/** The bands of the hall, by layer id: back wall, columns and furniture, the foreground arch and the drapes. */
export const HALL_BANDS: Readonly<Record<string, readonly LayerBand[]>> = Object.freeze({
  'layer-1': [WALL_BAND],
  'layer-2': [
    columnAt('left'),
    columnAt('right'),
    {
      name: 'hall-furniture',
      // Bottom right, clear of the arch (owner, 2026-12-04).
      placeholder: { slot: 'hall-furniture', bounds: { x0: 0.72, y0: 0.74, x1: 0.88, y1: 0.92 } },
      art: { bounds: { x0: 0.67, y0: 0.5, x1: 0.9, y1: 0.86 }, fit: 'width', anchor: BOTTOM },
    },
  ],
  'layer-4': [
    {
      name: 'hall-arch',
      placeholder: { slot: 'hall-arch', bounds: { x0: 0, y0: 0, x1: 1, y1: 0.05 } },
      art: { bounds: { x0: -0.05, y0: -0.05, x1: 1.05, y1: 0.2 }, fit: 'width', anchor: TOP },
    },
    {
      name: 'hall-drape-left',
      placeholder: { slot: 'hall-drape-left', bounds: { x0: 0, y0: 0, x1: 0.06, y1: 1 } },
      art: { bounds: { x0: -0.1, y0: -0.03, x1: 0.2, y1: 1.03 }, fit: 'height', anchor: { x: 0, y: 0.5 } },
      // The drapes sway very slowly about their top (art-and-theme Req 6.2).
      motion: { group: 'hall-drape-left', pivot: { x: 0.5, y: 0 } },
    },
    {
      name: 'hall-drape-right',
      placeholder: { slot: 'hall-drape-right', bounds: { x0: 0.94, y0: 0, x1: 1, y1: 1 } },
      art: { bounds: { x0: 0.8, y0: -0.03, x1: 1.1, y1: 1.03 }, fit: 'height', anchor: { x: 1, y: 0.5 } },
      motion: { group: 'hall-drape-right', pivot: { x: 0.5, y: 0 } },
    },
  ],
});
