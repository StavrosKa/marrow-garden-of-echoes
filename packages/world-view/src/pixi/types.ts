// The types of the Scene Manager (design 7.1, 1.2). The app sees these types and never a Pixi object.
import type { Vec2 } from 'marrow/core';
import type { TravelRange } from '../core/overscan';
import type { LayerDef } from '../core/layers';
import type { Tuning } from '../core/tuning';
import type { ProjectionFrame, Rect, View, WorldPoint } from '../core/types';
import type { HostLike } from './ports';

/** A placeholder shape. Its bounds are in unit coordinates: `x0`, `x1` are fractions of the width, `y0`, `y1` of the height. */
export interface ShapeSpec {
  readonly kind: 'rect' | 'ellipse' | 'roundRect';
  readonly bounds: Rect;
  readonly colour: number;
  /** An accent shape is drawn in its own layer of the group, and its alpha is FrameData.accentAlpha. */
  readonly accent?: boolean;
}

/**
 * How an image fills its bounds. `stretch` fills the box; `width` keeps the box width and the image's ratio; `height`
 * keeps the box height and the image's ratio; `cover` keeps the ratio and covers the whole box.
 */
export type ImageFit = 'stretch' | 'width' | 'height' | 'cover';

/**
 * An image in a layer (art-and-theme design 1.1). The source is opaque to world-view: an image or canvas element that the
 * Pixi port turns into a texture. Its bounds are in the unit coordinates of the shapes.
 */
export interface ImageSpec {
  readonly source: unknown;
  /** The pixel size of the source. Only its ratio is used. */
  readonly width: number;
  readonly height: number;
  readonly bounds: Rect;
  /** Default `stretch`. */
  readonly fit?: ImageFit;
  /** The relative point (0 to 1 on each axis) of the bounds and of the image that are pinned together. Default the centre. */
  readonly anchor?: Vec2;
  readonly flipX?: boolean;
  /** An accent image is drawn in the accent group, and its alpha is FrameData.accentAlpha, as accent shapes. */
  readonly accent?: boolean;
  /** When given, the image moves with its group's value in FrameData.imageMotion (art-and-theme design 5b). */
  readonly motion?: ImageMotionSpec;
}

/**
 * How an image moves (art-and-theme Req 6.1, 6.2): the group whose motion it takes, and the relative point of the drawn image
 * (0 to 1 on each axis) it turns about. Images of one group move together, as the grey and the coloured version of a piece.
 */
export interface ImageMotionSpec {
  readonly group: string;
  readonly pivot: Vec2;
}

/** A group's motion in a frame: a turn about the pivot, in radians, and a sideways shift, in layer units (screen heights). */
export interface ImageMotion {
  readonly rotation: number;
  readonly shift: number;
}

/** A layer as the scene draws it: its table row (LayerDef, with the factor resolved), a fill, shapes and images. */
export interface SceneLayerSpec extends LayerDef {
  /** The colour of a backdrop layer. Required for a backdrop layer, unused otherwise. */
  readonly fill?: number;
  readonly shapes: readonly ShapeSpec[];
  /** Images, drawn after the shapes of their group. Optional, so a layer of shapes only is unchanged. */
  readonly images?: readonly ImageSpec[];
}

/** A target's image: drawn at its position, in place of the disc (art-and-theme design 1.1). */
export interface TargetImage {
  readonly source: unknown;
  readonly width: number;
  readonly height: number;
  /** The longer edge of the drawn image, in hit radii. */
  readonly size: number;
  /** The relative point of the image (0 to 1 on each axis) drawn at the target's position. */
  readonly pin: Vec2;
}

/** A soft glow behind a target: `rings` concentric discs in the target colour, each at `alpha`, out to `radius` hit radii. */
export interface TargetGlow {
  readonly radius: number;
  readonly rings: number;
  readonly alpha: number;
}

/** A target: its world point on the interaction layer, its hit radius and its colour. */
export interface SceneTarget {
  readonly id: string;
  readonly point: WorldPoint;
  readonly r: number;
  readonly colour: number;
  /** When given, the image is drawn and the disc is not. */
  readonly image?: TargetImage;
  /** When given with an image, a glow in the target colour is drawn behind it. */
  readonly glow?: TargetGlow;
}

/** What the caller gives the Scene Manager each frame (design 7.1). */
export interface FrameData {
  /** `{ travel, head: decorativeHead }`, built once by the caller. */
  readonly view: View;
  /** `{ travel, head: interactionHead }`, built once by the caller. Dwell and render read this object. */
  readonly interactionView: View;
  readonly interactionHead: Vec2;
  readonly decorativeHead: Vec2;
  readonly cover: number;
  /** The progress in the fade style, else 0. Drives the accent shapes. */
  readonly accentAlpha: number;
  readonly travelling: boolean;
  /** Ids of the targets that are active (they can be selected). */
  readonly active: ReadonlySet<string>;
  /** Ids of the targets that are drawn. Every active target is shown. */
  readonly shown: ReadonlySet<string>;
  /** The motion of each image group in this frame. A group that is missing, or a frame without it, is at rest. */
  readonly imageMotion?: Readonly<Record<string, ImageMotion>>;
}

/** The hit circle of an active target, in screen units. */
export interface HitCircle {
  readonly id: string;
  readonly centre: Vec2;
  readonly radius: number;
}

/** An applied value of a layer or target container, read back for the debug panel (Req 11.7). */
export interface DebugEntry {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly visible: boolean;
}

export interface SceneManagerOptions {
  /** The play area element. A HostLike is any element with the size and style the scene reads. */
  readonly host: HostLike;
  /** In table order, which is the draw order (Req 2.10). */
  readonly layers: readonly SceneLayerSpec[];
  readonly targets: readonly SceneTarget[];
  readonly sceneScale: number;
  /** The travel range of the scene, for the backdrop rectangles (Req 4.4). */
  readonly travelRange: TravelRange;
  readonly coverColour: number;
  /**
   * The visible disc of a target as a fraction of its hit radius (design 7.2). Steering wants the
   * visible circle smaller than the hit circle, and the app sets that value. Default 1: the disc is
   * drawn at the hit radius. The hit circle does not depend on it.
   */
  readonly targetVisualRatio?: number;
  /** Returns the frame's data for the raw frame delta in ms. Called once per rendered frame. */
  readonly getFrame: (dtMs: number) => FrameData;
  readonly onFrame?: (circles: readonly HitCircle[]) => void;
  readonly tuning?: Tuning;
}

export interface SceneManager {
  start(): Promise<void>;
  dispose(): void;
  /** The hit circles of the frame being processed. Empty outside a frame. */
  hitCircles(): readonly HitCircle[];
  /** The projection frame that the last frame used. */
  projectionFrame(): ProjectionFrame;
  setTargets(targets: readonly SceneTarget[]): void;
  setTargetColour(id: string, colour: number): void;
  debugLayers(): readonly DebugEntry[];
  debugTargets(): readonly DebugEntry[];
  canvasSize(): { width: number; height: number };
}
