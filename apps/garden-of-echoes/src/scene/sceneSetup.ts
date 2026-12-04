// The inputs of the Scene Manager (garden-level design 2.8, 3 steps 4 and 6; requirements 2.4, 2.7, 22.2). The layers come
// from the layer table of the current backdrop in table order, and each frame's data comes from the session: the travel
// distance and cover, whether the session is travelling, and which targets are active and shown. The head offsets come from
// the caller: the interaction head for the targets, and the live head for the decorative layers.
import type { MotionLevel, Vec2 } from 'marrow/core';
import { travelDistanceOf, type SessionState } from '../session/machine';
import { ROUTE } from '../session/stageOrder';
import { resolveLayerTable, TUNING as WORLD_TUNING, type LayerTableEntry, type Rect, type View } from 'world-view';
import type { FrameData, ImageMotion, ImageMotionSpec, ImageSpec, SceneLayerSpec, SceneTarget, ShapeSpec } from 'world-view/pixi';
import { BLOOM_ROLES, type GardenState } from '../session/stageDriver';
import { REPLAY_TARGET_ID } from '../stages/whisper-hall/rules';
import { lanternSceneKey, lanternSceneTargets } from '../stages/lantern-glade/scene';
import { whisperSceneKey, whisperSceneTargets } from '../stages/whisper-glade/scene';
import { colourNumber, theme, type ThemeToken } from '../ui/theme';
import { FOREST_LAYERS, WHISPER_LAYERS } from './forestLayers';
import { HALL_BANDS, HALL_LAYERS } from './hallLayers';
import { BLOOM_BANDS, BLOOM_LAYERS } from './bloomLayers';
import type { ArtName } from './artRegistry';
import { artOf } from './artStore';
import { spriteSlot, type SpriteName } from './spriteSlot';
import { ECHO_IMAGE, withTargetArt } from './targetArt';

/** The Scene Manager's targets of the stage in progress: the lanterns, or the Whisper Glade targets, or none. */
export function sceneTargetsOf(state: GardenState): SceneTarget[] {
  if (state.stage?.kind === 'whisper') return whisperSceneTargets(state);
  if (state.stage?.kind === 'hall-door') return placeholderSceneTargets(state);
  if (state.stage?.kind === 'bloom') return bloomSceneTargets(state);
  if (state.stage?.kind === 'hall') return hallSceneTargets(state);
  return lanternSceneTargets(state);
}

/**
 * The four control places of Bloom as plain discs (bloom-garden task 4). Task 5 gives each control its shape mark.
 */
function bloomSceneTargets(state: GardenState): SceneTarget[] {
  const stage = state.stage;
  const placed = state.placed;
  if (stage === null || stage.kind !== 'bloom' || placed === null) return [];
  const colour = spriteSlot('lantern-lit').drawable[0]?.colour ?? 0;
  return BLOOM_ROLES.map((role): SceneTarget => ({ id: `bloom-place:${role}`, point: stage.controls[role], r: placed.snapshot.radius, colour }));
}

/** The one target in front of the hall at its placed point: the owner's orb on the stone arch, then a disc on the door handle. */
function placeholderSceneTargets(state: GardenState): SceneTarget[] {
  const stage = state.stage;
  const placed = state.placed;
  const point = placed?.points[0];
  if (stage === null || stage.kind !== 'hall-door' || placed === null || point === undefined) return [];
  const target: SceneTarget = { id: stage.rule.targetId, point, r: placed.snapshot.radius, colour: spriteSlot('lantern-unlit').drawable[0]?.colour ?? 0 };
  return [stage.rule.phase === 'arch' ? withTargetArt(target, 'echo-orb', ECHO_IMAGE) : target];
}

/**
 * The three echo objects and the replay target, at their placed points (hall-level Req 5.1). An echo object is the owner's
 * orb once it has loaded (art-and-theme task 4), with its swirl and shape mark in hallDecor; the replay target stays a disc.
 */
function hallSceneTargets(state: GardenState): SceneTarget[] {
  const stage = state.stage;
  const placed = state.placed;
  if (stage === null || stage.kind !== 'hall' || placed === null) return [];
  const colour = spriteSlot('lantern-unlit').drawable[0]?.colour ?? 0;
  const lit = spriteSlot('lantern-lit').drawable[0]?.colour ?? colour;
  return [
    ...stage.rule.items.map((id, index): SceneTarget =>
      withTargetArt({ id, point: stage.roles.echoes[index] as SceneTarget['point'], r: placed.snapshot.radius, colour }, 'echo-orb', ECHO_IMAGE),
    ),
    { id: REPLAY_TARGET_ID, point: stage.roles.replay, r: placed.snapshot.radius, colour: lit },
  ];
}

/** The key of the scene targets: the scene is updated only when this changes. */
export function sceneKeyOf(state: GardenState): string {
  if (state.stage?.kind === 'whisper') return whisperSceneKey(state);
  if (state.stage?.kind === 'bloom') return `bloom:${state.placed?.points.length ?? 0}:${state.placed?.snapshot.radius ?? 0}`;
  if (state.stage?.kind === 'hall-door') {
    return `${state.stage.kind}:${state.stage.rule.phase}:${state.stage.rule.done ? 1 : 0}:${state.placed?.points.length ?? 0}:${state.placed?.snapshot.radius ?? 0}`;
  }
  if (state.stage?.kind === 'hall') return `hall:${state.placed?.points.length ?? 0}:${state.placed?.snapshot.radius ?? 0}`;
  return lanternSceneKey(state);
}

/** The visible disc of a target as a fraction of its hit radius, so the visible circle is smaller (steering 4). */
export const TARGET_VISUAL_RATIO = 0.5;

/** The cover of a cross-fade is the darkest grey of the ramp (Req 2.4). */
export const COVER_TOKEN: ThemeToken = 'grey0';

/**
 * The backdrop of the scene: the Lantern Glade forest, the Whisper Glade (Req 2.4), the Whisper Glade without its ground in
 * front of the hall door, or the inside of the hall (hall-level Req 3). Each has its own layers.
 */
export type Backdrop = 'lantern' | 'whisper' | 'door' | 'hall' | 'bloom';

/** The indexes of journey A and of the two doors in the route, the travels the backdrop switches belong to. */
const JOURNEY_A_STEP = ROUTE.findIndex((step) => step.kind === 'travel' && step.journey === 'journeyA');
const DOOR_HALL_STEP = ROUTE.findIndex((step) => step.kind === 'travel' && step.journey === 'doorHall');
const DOOR_GARDEN_STEP = ROUTE.findIndex((step) => step.kind === 'travel' && step.journey === 'doorGarden');

/**
 * The backdrop of the scene in this frame. It switches once, to the Whisper Glade, and never back (`current` latches it).
 * Full and Gentle switch when journey A arrives, in the frame where the session leaves TRAVELLING. Reduced motion
 * switches at the plateau of its cross-fade, where the cover is full, so the switch is hidden under the cover (Req 2.4).
 */
export function backdropOf(session: SessionState, motion: MotionLevel, current: Backdrop): Backdrop {
  // The hall (hall-level Req 2, 10): inside from the arrival of the door travel (in Reduced motion, from the plateau of its
  // cross-fade) until the garden is reached (in Reduced motion, from the plateau of the cross-fade out).
  const covered = (step: number): boolean => session.phase === 'TRAVELLING' && session.step === step && (session.travel?.cover ?? 0) >= 1;
  // Bloom has its own garden (bloom-garden Req 1.1 to 1.3): from the arrival of the garden threshold, in Reduced motion from the
  // plateau of its cross-fade. It never switches back.
  if (current === 'bloom' || session.stage === 'bloom') return 'bloom';
  if (current === 'hall') return motion === 'reduced' && covered(DOOR_GARDEN_STEP) ? 'bloom' : 'hall';
  if (session.stage === 'whisper-hall' || (motion === 'reduced' && covered(DOOR_HALL_STEP))) return 'hall';
  // In front of the hall door the path is taken away, so only the door and the background are left (owner's request,
  // 2026-12-03). It stays so through the door travel, until the hall.
  if (current === 'door' || session.phase === 'AT_DOOR') return 'door';
  if (current === 'whisper') return 'whisper';
  if (session.stage === 'whisper-glade') return 'whisper';
  if (session.done.includes('whisper-glade')) return 'whisper';
  const crossing =
    motion === 'reduced' &&
    session.phase === 'TRAVELLING' &&
    session.step === JOURNEY_A_STEP &&
    (session.travel?.cover ?? 0) >= 1;
  return crossing ? 'whisper' : 'lantern';
}

/** Whether a fill names a colour of the theme. Layer fills are theme tokens, so the scene takes them from the theme. */
function themeTokenOf(fill: unknown): ThemeToken | undefined {
  return typeof fill === 'string' && Object.hasOwn(theme, fill) ? (fill as ThemeToken) : undefined;
}

/** Where an art file sits in its layer: bounds in unit coordinates, a fit and an anchor (art-and-theme design 4.1). */
export interface ArtPlacement {
  readonly bounds: Rect;
  readonly fit: NonNullable<ImageSpec['fit']>;
  readonly anchor: { readonly x: number; readonly y: number };
}

/**
 * One art file in a band of its layer. A name with a sprite slot has a placeholder, drawn in its `placeholder` bounds while
 * the image has not loaded; a name without one (fog, foliage, grass) draws nothing until it has loaded.
 */
export interface LayerBand {
  readonly name: ArtName;
  readonly placeholder?: { readonly slot: SpriteName; readonly bounds: Rect };
  readonly art: ArtPlacement;
  /** The ambient group the file moves with and the point it turns about (art-and-theme Req 6.1, 6.2; scene/ambient.ts). */
  readonly motion?: ImageMotionSpec;
}

const BOTTOM = { x: 0.5, y: 1 } as const;
const TOP = { x: 0.5, y: 0 } as const;

/** A file whose width spans x0..x1 of the screen width, with its bottom edge at `bottom`. */
function widthAt(x0: number, x1: number, bottom: number): ArtPlacement {
  return { bounds: { x0, y0: 0, x1, y1: bottom }, fit: 'width', anchor: BOTTOM };
}

/** A file whose width spans x0..x1 of the screen width, with its top edge at `top`. */
function widthFrom(x0: number, x1: number, top: number): ArtPlacement {
  return { bounds: { x0, y0: top, x1, y1: 1 }, fit: 'width', anchor: TOP };
}

/**
 * A trunk the full height of the screen and a little more, pinned past one screen edge so the head parallax never shows its
 * edge. `inset` brings it in from that edge, so a window narrower than the scene still shows part of it.
 */
function trunkAt(side: 'left' | 'right', inset = 0): ArtPlacement {
  return side === 'left'
    ? { bounds: { x0: -0.12 + inset, y0: -0.03, x1: 0.5, y1: 1.03 }, fit: 'height', anchor: { x: 0, y: 0.5 } }
    : { bounds: { x0: 0.5, y0: -0.03, x1: 1.12 - inset, y1: 1.03 }, fit: 'height', anchor: { x: 1, y: 0.5 } };
}

/** The sky covers the frame, cut at the sides, with its bottom at the bottom of the frame. */
const SKY_BAND: LayerBand = {
  name: 'forest-sky',
  placeholder: { slot: 'forest-sky', bounds: { x0: 0, y0: 0, x1: 1, y1: 1 } },
  art: { bounds: { x0: -0.05, y0: -0.05, x1: 1.05, y1: 1.05 }, fit: 'cover', anchor: BOTTOM },
};
const HILLS_BAND: LayerBand = {
  name: 'forest-hills',
  placeholder: { slot: 'forest-hills', bounds: { x0: -0.3, y0: 0.38, x1: 1.3, y1: 1.3 } },
  art: widthAt(-0.15, 1.15, 0.78),
};
/** Fog sits behind the interaction layer, at the foot of the far trees (art-and-theme Req 4.2). */
const FOG_BANDS: readonly LayerBand[] = [
  { name: 'fog-1', art: widthAt(-0.1, 0.55, 0.86), motion: { group: 'fog-1', pivot: { x: 0.5, y: 0.5 } } },
  { name: 'fog-2', art: widthAt(0.45, 1.1, 0.86), motion: { group: 'fog-2', pivot: { x: 0.5, y: 0.5 } } },
];
/** Foliage hangs in the top corners and grass sits in the bottom corners, outside the middle band (Req 4.2). */
/** Foliage turns about its top corner at the screen edge, and grass about the middle of its foot (art-and-theme Req 6.1). */
const CORNER_BANDS: readonly LayerBand[] = [
  { name: 'foliage-1', art: widthFrom(-0.1, 0.3, -0.02), motion: { group: 'foliage-1', pivot: { x: 0, y: 0 } } },
  { name: 'foliage-2', art: widthFrom(0.7, 1.1, -0.02), motion: { group: 'foliage-2', pivot: { x: 1, y: 0 } } },
  { name: 'grass-1', art: widthAt(-0.05, 0.3, 1.02), motion: { group: 'grass-1', pivot: { x: 0.5, y: 1 } } },
  { name: 'grass-2', art: widthAt(0.7, 1.05, 1.02), motion: { group: 'grass-2', pivot: { x: 0.5, y: 1 } } },
];

/**
 * The journey props (art-and-theme task 4): a group of stones and a group of mushrooms on the ground, one on each side of the
 * path, below the slots of both glades, so the journeys pass them. Each glade has its own pair.
 */
const LANTERN_PROPS: readonly LayerBand[] = [
  { name: 'stones-1', art: widthAt(0.19, 0.35, 0.97) },
  { name: 'mushrooms-1', art: widthAt(0.66, 0.8, 0.97) },
];
const WHISPER_PROPS: readonly LayerBand[] = [
  { name: 'mushrooms-2', art: widthAt(0.2, 0.34, 0.97) },
  { name: 'stones-2', art: widthAt(0.65, 0.81, 0.97) },
];
/** The hall in the distance, among the far trees at the path's vanishing point, so journey B walks towards it (art-and-motion.md, "Travel"). */
const HALL_EXTERIOR_BAND: LayerBand = { name: 'hall-exterior', art: widthAt(0.42, 0.58, 0.53) };

/** The bands of the lantern forest, by layer id (art-and-motion.md file names). */
const FOREST_BANDS: Readonly<Record<string, readonly LayerBand[]>> = {
  'layer-0': [SKY_BAND],
  'layer-1': [HILLS_BAND],
  'layer-2': [
    {
      name: 'forest-fartrees-a',
      placeholder: { slot: 'forest-fartrees-a', bounds: { x0: -0.1, y0: 0.5, x1: 1.1, y1: 0.85 } },
      art: widthAt(-0.1, 1.1, 0.86),
    },
    ...FOG_BANDS,
  ],
  'layer-3': [
    { name: 'glade1-ground', placeholder: { slot: 'glade1-ground', bounds: { x0: 0, y0: 0.72, x1: 1, y1: 1 } }, art: widthAt(-0.1, 1.1, 1.02) },
    ...LANTERN_PROPS,
  ],
  'layer-4': [
    { name: 'glade1-trunk-left', placeholder: { slot: 'glade1-trunk-left', bounds: { x0: 0, y0: 0, x1: 0.14, y1: 1 } }, art: trunkAt('left') },
    { name: 'glade1-trunk-right', placeholder: { slot: 'glade1-trunk-right', bounds: { x0: 0.86, y0: 0, x1: 1, y1: 1 } }, art: trunkAt('right') },
    ...CORNER_BANDS,
  ],
};

/**
 * The bands of the Whisper Glade. The sky, the hills, the fog and the corners are the forest's own, and the other layers
 * have their own slots (Req 2.4, 22.3). Its own files that have not arrived stay placeholders (art-and-theme Req 4.5).
 */
const WHISPER_BANDS: Readonly<Record<string, readonly LayerBand[]>> = {
  'layer-0': [SKY_BAND],
  'layer-1': [HILLS_BAND],
  'layer-2': [
    {
      name: 'forest-fartrees-b',
      placeholder: { slot: 'forest-fartrees-b', bounds: { x0: -0.1, y0: 0.48, x1: 1.1, y1: 0.8 } },
      art: widthAt(-0.1, 1.1, 0.84),
    },
    HALL_EXTERIOR_BAND,
    ...FOG_BANDS,
  ],
  'layer-3': [
    { name: 'glade2-ground', placeholder: { slot: 'glade2-ground', bounds: { x0: 0, y0: 0.7, x1: 1, y1: 1 } }, art: widthAt(-0.1, 1.1, 1.02) },
    ...WHISPER_PROPS,
  ],
  'layer-4': [
    { name: 'glade2-trunk-left', placeholder: { slot: 'glade2-trunk-left', bounds: { x0: 0, y0: 0, x1: 0.1, y1: 1 } }, art: trunkAt('left', 0.06) },
    { name: 'glade2-trunk-right', placeholder: { slot: 'glade2-trunk-right', bounds: { x0: 0.9, y0: 0, x1: 1, y1: 1 } }, art: trunkAt('right', 0.06) },
    ...CORNER_BANDS,
  ],
};

/** The far layers end at the foot of the fog; the door backdrop zooms them from the top centre by this much, so they reach the bottom edge. */
export const DOOR_ZOOM = 1 / 0.86;

const zoomRect = (r: Rect): Rect => ({
  x0: 0.5 + (r.x0 - 0.5) * DOOR_ZOOM,
  x1: 0.5 + (r.x1 - 0.5) * DOOR_ZOOM,
  y0: r.y0 * DOOR_ZOOM,
  y1: r.y1 * DOOR_ZOOM,
});
const zoomBand = (band: LayerBand): LayerBand => ({
  ...band,
  art: { ...band.art, bounds: zoomRect(band.art.bounds) },
  ...(band.placeholder === undefined ? {} : { placeholder: { ...band.placeholder, bounds: zoomRect(band.placeholder.bounds) } }),
});

/**
 * The Whisper Glade in front of the hall door (owner, 2026-12-04): no ground, props or hall, and the far layers zoomed so no
 * empty strip is left under the fog. The hall and its door are drawn by the door stage itself, after the arch (hallDecor.ts).
 */
const DOOR_BANDS: Readonly<Record<string, readonly LayerBand[]>> = {
  'layer-0': [SKY_BAND],
  'layer-1': [zoomBand(HILLS_BAND)],
  // The far trees are drawn in the DOM, behind the house (hallDecor.ts), so they are left out of the canvas here.
  'layer-2': (WHISPER_BANDS['layer-2'] ?? []).filter((band) => band !== HALL_EXTERIOR_BAND && band.name !== 'forest-fartrees-b').map(zoomBand),
  'layer-3': [],
  'layer-4': WHISPER_BANDS['layer-4'] ?? [],
};

/** The layer table and the bands of each backdrop. */
const SCENES: Readonly<Record<Backdrop, { readonly table: readonly LayerTableEntry[]; readonly bands: Readonly<Record<string, readonly LayerBand[]>> }>> = {
  lantern: { table: FOREST_LAYERS, bands: FOREST_BANDS },
  whisper: { table: WHISPER_LAYERS, bands: WHISPER_BANDS },
  door: { table: WHISPER_LAYERS, bands: DOOR_BANDS },
  hall: { table: HALL_LAYERS, bands: HALL_BANDS },
  bloom: { table: BLOOM_LAYERS, bands: BLOOM_BANDS },
};

/** The placeholder shapes of one layer: the slot drawable of each band whose image has not loaded, moved to its bounds. */
function shapesOf(layerId: string, bands: Readonly<Record<string, readonly LayerBand[]>>): ShapeSpec[] {
  return (bands[layerId] ?? []).flatMap((band) => {
    if (band.placeholder === undefined || artOf(band.name) !== undefined) return [];
    const { bounds } = band.placeholder;
    return spriteSlot(band.placeholder.slot).drawable.map((shape) => ({ ...shape, bounds }));
  });
}

/**
 * The images of one layer (art-and-theme Req 4.1, 4.3): each loaded file twice, its grey version in the base group and its
 * coloured version in the accent group, whose alpha is the reveal. A file without a grey version is drawn once, in colour.
 */
function imagesOf(layerId: string, bands: Readonly<Record<string, readonly LayerBand[]>>): ImageSpec[] {
  return (bands[layerId] ?? []).flatMap((band): ImageSpec[] => {
    const art = artOf(band.name);
    if (art === undefined) return [];
    const base = { width: art.width, height: art.height, flipX: art.flipX, ...band.art, ...(band.motion === undefined ? {} : { motion: band.motion }) };
    if (art.grey === undefined) return [{ ...base, source: art.colour }];
    return [
      { ...base, source: art.grey },
      { ...base, source: art.colour, accent: true },
    ];
  });
}

/** The bands of a backdrop, by layer id. Tests read them to check the foreground against the middle band (art-and-theme Req 4.2). */
export function bandsOf(backdrop: Backdrop): Readonly<Record<string, readonly LayerBand[]>> {
  return SCENES[backdrop].bands;
}

/** The layers of a backdrop in table order, with a backdrop fill where the table gives one and the placeholder shapes of each. */
export function sceneLayersOf(backdrop: Backdrop): SceneLayerSpec[] {
  const { table, bands } = SCENES[backdrop];
  const defs = resolveLayerTable(table, WORLD_TUNING);
  return defs.map((def, index) => {
    const entry: LayerTableEntry | undefined = table[index];
    const token = themeTokenOf(entry?.fill);
    return {
      ...def,
      fill: token === undefined ? undefined : colourNumber(token),
      shapes: shapesOf(def.id, bands),
      images: imagesOf(def.id, bands),
    };
  });
}

/** The lantern forest's layers (the backdrop before journey A arrives). */
export function forestSceneLayers(): SceneLayerSpec[] {
  return sceneLayersOf('lantern');
}

/** What the scene reads each frame from the session and the stage (design 3 step 6). */
export interface FrameInput {
  readonly session: SessionState;
  /** Ids of the targets that can be selected now. */
  readonly active: readonly string[];
  /** Ids of the targets that are drawn. */
  readonly shown: readonly string[];
  /** The head offset of the interaction layer (held during a dwell). The targets and their hit areas share it. */
  readonly head: Vec2;
  /** The live head offset, which the decorative layers follow (steering 8). */
  readonly decorativeHead: Vec2;
  /** The colour reveal, 0 to 1 (art-and-theme Req 4.4): the alpha of the coloured images. Default 0. */
  readonly reveal?: number;
  /** The ambient motion of each group in this frame (art-and-theme Req 6.1, 6.2). Without it every image is at rest. */
  readonly imageMotion?: Readonly<Record<string, ImageMotion>>;
}

/** The frame data of the Scene Manager: the view of the travel, the head offsets and the targets' states. */
export function frameDataOf(input: FrameInput): FrameData {
  const travel = input.session.travel;
  const view: View = { travel: travelDistanceOf(input.session), head: input.head };
  return {
    view,
    interactionView: view,
    interactionHead: input.head,
    decorativeHead: input.decorativeHead,
    cover: travel?.cover ?? 0,
    accentAlpha: input.reveal ?? 0,
    travelling: input.session.phase === 'TRAVELLING',
    active: new Set(input.active),
    shown: new Set(input.shown),
    ...(input.imageMotion === undefined ? {} : { imageMotion: input.imageMotion }),
  };
}
