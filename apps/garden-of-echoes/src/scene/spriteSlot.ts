// Sprite slots (garden-level design 2.9; requirements 22.1 to 22.4). A stage asks for a sprite by its file name, and the
// slot says what to draw: a placeholder made of plain shapes in code, in the grey ramp and the lantern colour only
// (art-and-motion.md), and the owner's image once it has loaded (art-and-theme Req 3.2). When a file arrives, only the
// registry changes, and no stage logic changes. The shapes use unit coordinates: 0 to 1 across the sprite's own box.
import type { ShapeSpec } from 'world-view/pixi';
import { colourNumber, type ThemeToken } from '../ui/theme';
import { artOf, type ArtImage } from './artStore';

/** The file names of art-and-motion.md for the sprites of this spec. A slot is requested by one of these names. */
export const SPRITE_NAMES = [
  'lantern-unlit',
  'lantern-lit',
  'spirit-blue',
  'spirit-gold',
  'hall-door-frame',
  'hall-door-leaf',
  'forest-sky',
  'forest-hills',
  'forest-fartrees-a',
  'glade1-ground',
  'glade1-trunk-left',
  'glade1-trunk-right',
  'glade2-ground',
  'forest-fartrees-b',
  'glade2-trunk-left',
  'glade2-trunk-right',
  'echo-orb',
  'echo-swirl',
  'candle-unlit',
  'candle-lit',
  'hall-wall',
  'hall-columns',
  'hall-furniture',
  'hall-arch',
  'hall-drape-left',
  'hall-drape-right',
  'hall-backdoor-frame',
  'hall-backdoor-leaf',
  'bloom-backdrop',
  'bloom-ground',
] as const;

export type SpriteName = (typeof SPRITE_NAMES)[number];

export interface SpriteSlot {
  readonly name: SpriteName;
  /** The placeholder shapes, in unit coordinates. */
  readonly drawable: readonly ShapeSpec[];
  /** The owner's image once it has loaded (art-and-theme Req 3.2). The placeholder stays in `drawable` either way. */
  readonly image?: ArtImage;
}

/**
 * The colour of each placeholder. Only the grey ramp and lanternWarm are used before the final art pass, except Bloom, which
 * is fully coloured (bloom-garden Req 1.2): its sky is night3 and its ground foliage.
 */
const COLOUR: Readonly<Record<SpriteName, ThemeToken>> = {
  'lantern-unlit': 'grey6',
  'lantern-lit': 'lanternWarm',
  'spirit-blue': 'grey6',
  'spirit-gold': 'lanternWarm',
  'hall-door-frame': 'grey3',
  'hall-door-leaf': 'grey2',
  'forest-sky': 'grey1',
  'forest-hills': 'grey2',
  'forest-fartrees-a': 'grey3',
  'glade1-ground': 'grey4',
  'glade1-trunk-left': 'grey0',
  'glade1-trunk-right': 'grey0',
  'glade2-ground': 'grey5',
  'forest-fartrees-b': 'grey2',
  'glade2-trunk-left': 'grey1',
  'glade2-trunk-right': 'grey1',
  'echo-orb': 'grey6',
  'echo-swirl': 'grey5',
  'candle-unlit': 'grey6',
  'candle-lit': 'lanternWarm',
  'hall-wall': 'grey2',
  'hall-columns': 'grey3',
  'hall-furniture': 'grey1',
  'hall-arch': 'grey1',
  'hall-drape-left': 'grey1',
  'hall-drape-right': 'grey1',
  'hall-backdoor-frame': 'grey4',
  'hall-backdoor-leaf': 'grey2',
  'bloom-backdrop': 'night3',
  'bloom-ground': 'foliage',
};

/** The shape of each placeholder: a lantern is a rounded body, and a door is a plain frame. */
const KIND: Readonly<Record<SpriteName, ShapeSpec['kind']>> = {
  'lantern-unlit': 'roundRect',
  'lantern-lit': 'roundRect',
  'spirit-blue': 'ellipse',
  'spirit-gold': 'ellipse',
  'hall-door-frame': 'rect',
  'hall-door-leaf': 'rect',
  'forest-sky': 'rect',
  'forest-hills': 'ellipse',
  'forest-fartrees-a': 'roundRect',
  'glade1-ground': 'rect',
  'glade1-trunk-left': 'rect',
  'glade1-trunk-right': 'rect',
  'glade2-ground': 'rect',
  'forest-fartrees-b': 'roundRect',
  'glade2-trunk-left': 'rect',
  'glade2-trunk-right': 'rect',
  'echo-orb': 'ellipse',
  'echo-swirl': 'ellipse',
  'candle-unlit': 'roundRect',
  'candle-lit': 'roundRect',
  'hall-wall': 'rect',
  'hall-columns': 'rect',
  'hall-furniture': 'roundRect',
  'hall-arch': 'rect',
  'hall-drape-left': 'rect',
  'hall-drape-right': 'rect',
  'hall-backdoor-frame': 'roundRect',
  'hall-backdoor-leaf': 'roundRect',
  'bloom-backdrop': 'rect',
  'bloom-ground': 'rect',
};

/**
 * The drawable of a sprite slot. Every name in SPRITE_NAMES has one, so a stage never gets an empty slot. The
 * name is a stable key, and the source behind it can change without a change to the caller (Req 22.4).
 */
export function spriteSlot(name: SpriteName): SpriteSlot {
  const shape: ShapeSpec = {
    kind: KIND[name],
    bounds: { x0: 0, y0: 0, x1: 1, y1: 1 },
    colour: colourNumber(COLOUR[name]),
  };
  const image = artOf(name);
  return image === undefined ? { name, drawable: [shape] } : { name, drawable: [shape], image };
}
