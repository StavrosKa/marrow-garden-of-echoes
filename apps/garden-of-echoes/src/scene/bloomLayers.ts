// The layer table and the bands of Bloom (bloom-garden design section 8.1; requirements 1.1 to 1.3). The rows have the depths
// and factors of the forest, so the world-view checks of every segment hold here too. Bloom is fully coloured: its files have
// no grey version (artRegistry NO_GREY), and its placeholders use night3 and foliage. The controls and the drawing area sit on
// the Bloom layer of the content, which the stage places; the plants are drawn over the scene in the DOM (ui/bloomDecor.ts).
// There is no foreground band, so nothing in front can cover the area or a control.
import type { LayerTableEntry } from 'world-view';
import type { LayerBand } from './sceneSetup';
import { INTERACTION_LAYER } from './forestLayers';

/** Bloom's layers, farthest first. The sky layers are filled with the night steps, the colour of the garden at night. */
export const BLOOM_LAYERS: readonly LayerTableEntry[] = Object.freeze([
  { id: 'layer-0', depth: 4000, anchor: 0, backdrop: true, factor: 0, fill: 'night' },
  { id: 'layer-1', depth: 600, anchor: 0, backdrop: true, factor: 0.03, fill: 'night2' },
  { id: 'layer-2', depth: 120, anchor: 0, backdrop: false, factor: 0.1 },
  INTERACTION_LAYER,
  { id: 'layer-4', depth: 18, anchor: 0, backdrop: false, factor: 0.6 },
]);

const BOTTOM = { x: 0.5, y: 1 } as const;

/** The bands of Bloom, by layer id: the garden behind the hall, and its ground. */
export const BLOOM_BANDS: Readonly<Record<string, readonly LayerBand[]>> = Object.freeze({
  'layer-1': [
    {
      name: 'bloom-backdrop',
      placeholder: { slot: 'bloom-backdrop', bounds: { x0: 0, y0: 0, x1: 1, y1: 0.7 } },
      art: { bounds: { x0: -0.05, y0: -0.05, x1: 1.05, y1: 1.05 }, fit: 'cover', anchor: BOTTOM },
    },
  ],
  'layer-2': [
    {
      name: 'bloom-ground',
      placeholder: { slot: 'bloom-ground', bounds: { x0: -0.1, y0: 0.62, x1: 1.1, y1: 1.1 } },
      art: { bounds: { x0: -0.1, y0: 0.5, x1: 1.1, y1: 1.05 }, fit: 'width', anchor: BOTTOM },
    },
  ],
});
