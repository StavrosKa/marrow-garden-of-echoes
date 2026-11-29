// The layout of a layer image (art-and-theme design 1.2). Pure: it turns an image's bounds, fit and anchor into the
// rectangle it is drawn in, in layer units (screen units: y from 0 to 1 across the height, x from 0 to the aspect).
import type { Rect } from '../core/types';
import type { ImageSpec } from './types';

const HALF = 0.5;

/** The drawn rectangle of an image in layer units, for a frame of this aspect (width over height). */
export function imageRect(spec: ImageSpec, aspect: number): Rect {
  const boxX = spec.bounds.x0 * aspect;
  const boxY = spec.bounds.y0;
  const boxW = (spec.bounds.x1 - spec.bounds.x0) * aspect;
  const boxH = spec.bounds.y1 - spec.bounds.y0;
  const ratio = spec.height > 0 ? spec.width / spec.height : 1;
  let width = boxW;
  let height = boxH;
  switch (spec.fit ?? 'stretch') {
    case 'stretch':
      break;
    case 'width':
      height = boxW / ratio;
      break;
    case 'height':
      width = boxH * ratio;
      break;
    case 'cover':
      if (boxW / boxH > ratio) height = boxW / ratio;
      else width = boxH * ratio;
      break;
  }
  const ax = spec.anchor?.x ?? HALF;
  const ay = spec.anchor?.y ?? HALF;
  // The anchor point of the box and the same relative point of the image coincide.
  const x0 = boxX + ax * boxW - ax * width;
  const y0 = boxY + ay * boxH - ay * height;
  return { x0, y0, x1: x0 + width, y1: y0 + height };
}
