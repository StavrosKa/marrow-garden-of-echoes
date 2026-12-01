// The art registry (art-and-theme Req 3.1; design 3). Pure data: every art file name of art-and-motion.md, "Art files",
// and what the app draws for it: the owner's own file, another file mirrored, or nothing yet (the placeholder). Stage code
// never reads this table; it asks spriteSlot or the scene bands for a name.

/** Every art file name of art-and-motion.md, "Art files" (42 names). */
export const ART_NAMES = [
  'lantern-unlit', 'lantern-lit', 'spirit-blue', 'spirit-gold', 'echo-orb', 'echo-swirl',
  'forest-sky', 'forest-hills', 'forest-fartrees-a', 'fog-1', 'fog-2', 'foliage-1', 'foliage-2', 'foliage-3', 'grass-1', 'grass-2',
  'glade1-ground', 'glade1-trunk-left', 'glade1-trunk-right',
  'glade2-ground', 'forest-fartrees-b', 'glade2-trunk-left', 'glade2-trunk-right',
  'stones-1', 'stones-2', 'mushrooms-1', 'mushrooms-2', 'hall-exterior', 'hall-door-frame', 'hall-door-leaf',
  'hall-wall', 'hall-columns', 'hall-furniture', 'hall-arch', 'hall-drape-left', 'hall-drape-right',
  'hall-backdoor-frame', 'hall-backdoor-leaf', 'candle-unlit', 'candle-lit',
  'bloom-backdrop', 'bloom-ground',
] as const;

export type ArtName = (typeof ART_NAMES)[number];

/** What a name draws: its own file, another name's file with a horizontal flip, or nothing (the placeholder). */
export type ArtEntry =
  | { readonly kind: 'file' }
  | { readonly kind: 'reuse'; readonly of: ArtName; readonly flipX: boolean }
  | { readonly kind: 'none' };

/** The files the owner has delivered (as WebP in public/art). A name is added here when its file arrives. */
export const DELIVERED: ReadonlySet<ArtName> = new Set<ArtName>([
  'lantern-unlit', 'lantern-lit', 'spirit-blue', 'spirit-gold', 'echo-orb', 'echo-swirl',
  'forest-sky', 'forest-hills', 'forest-fartrees-a', 'fog-1', 'fog-2', 'foliage-1', 'foliage-2', 'foliage-3', 'grass-1', 'grass-2',
  'glade1-ground', 'glade1-trunk-left', 'glade1-trunk-right',
  'glade2-ground', 'forest-fartrees-b', 'glade2-trunk-left', 'glade2-trunk-right',
  'stones-1', 'stones-2', 'mushrooms-1', 'mushrooms-2', 'hall-exterior', 'hall-door-frame', 'hall-door-leaf',
  'hall-wall', 'hall-columns', 'hall-furniture', 'hall-arch', 'hall-drape-left',
  'hall-backdoor-frame', 'hall-backdoor-leaf', 'candle-unlit', 'candle-lit',
  'bloom-backdrop', 'bloom-ground',
]);

/** Reuse agreed by the owner (design 3): the right drape is the left drape mirrored, with no file of its own. */
const REUSE: Readonly<Partial<Record<ArtName, { readonly of: ArtName; readonly flipX: boolean }>>> = {
  'hall-drape-right': { of: 'hall-drape-left', flipX: true },
};

/** Names that have no grey version: targets, candles and Bloom (art-and-motion.md, "Uncoloured versions"). */
const NO_GREY: ReadonlySet<ArtName> = new Set<ArtName>([
  'lantern-unlit', 'lantern-lit', 'spirit-blue', 'spirit-gold', 'echo-orb', 'echo-swirl',
  'candle-unlit', 'candle-lit', 'bloom-backdrop', 'bloom-ground',
]);

/** The entry of a name. A delivered file wins over a reuse. */
export function artEntry(name: ArtName): ArtEntry {
  if (DELIVERED.has(name)) return { kind: 'file' };
  const reuse = REUSE[name];
  if (reuse !== undefined && DELIVERED.has(reuse.of)) return { kind: 'reuse', of: reuse.of, flipX: reuse.flipX };
  return { kind: 'none' };
}

/** Whether a file gets a grey version at load time (Req 3.4). */
export function hasGrey(name: ArtName): boolean {
  return !NO_GREY.has(name);
}

/** The URL of a delivered file under the app's base path (Req 2.4). */
export function artUrl(basePath: string, name: ArtName): string {
  const base = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${base}art/${name}.webp`;
}
