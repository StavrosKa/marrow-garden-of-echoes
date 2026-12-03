// The owner's images on the targets (art-and-theme Req 4.6, task 4). A target keeps its id, point, hit radius and colour; when
// its file has loaded it also carries the image, drawn in place of the disc. Without the file the disc stays (Req 3.2).
import type { SceneTarget, TargetGlow, TargetImage } from 'world-view/pixi';
import { artOf } from './artStore';
import type { ArtName } from './artRegistry';

/** How a target's image is drawn: its longer edge in hit radii, and the point of the image at the target centre. */
export interface TargetArtSpec {
  readonly size: number;
  readonly pin: TargetImage['pin'];
}

/** A spirit: a round body of light, centred on its target. */
export const SPIRIT_IMAGE: TargetArtSpec = Object.freeze({ size: 1.2, pin: Object.freeze({ x: 0.5, y: 0.5 }) });

/** An echo orb, centred on its target. The swirl (hallDecor) is drawn over it at the same size and centre. */
export const ECHO_IMAGE: TargetArtSpec = Object.freeze({ size: 2.4, pin: Object.freeze({ x: 0.5, y: 0.5 }) });

/** The target with the image of `name` when it has loaded, and with `glow` behind it when given; else the target unchanged. */
export function withTargetArt(target: SceneTarget, name: ArtName, spec: TargetArtSpec, glow?: TargetGlow): SceneTarget {
  const art = artOf(name);
  if (art === undefined) return target;
  const image: TargetImage = { source: art.colour, width: art.width, height: art.height, size: spec.size, pin: spec.pin };
  return glow === undefined ? { ...target, image } : { ...target, image, glow };
}
