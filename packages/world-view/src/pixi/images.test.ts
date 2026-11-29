// The layout of layer images (art-and-theme Req 1.2; design 1.2).
import { describe, expect, it } from 'vitest';
import { imageRect } from './images';
import type { ImageSpec } from './types';

const ASPECT = 2;

function spec(partial: Partial<ImageSpec>): ImageSpec {
  return { source: null, width: 400, height: 100, bounds: { x0: 0, y0: 0, x1: 1, y1: 1 }, ...partial };
}

function close(actual: number, expected: number): void {
  expect(actual).toBeCloseTo(expected, 9);
}

describe('imageRect (art-and-theme 1.2)', () => {
  it('stretch fills the bounds, with x scaled by the aspect', () => {
    const rect = imageRect(spec({ bounds: { x0: 0.25, y0: 0.1, x1: 0.75, y1: 0.6 } }), ASPECT);
    close(rect.x0, 0.5);
    close(rect.x1, 1.5);
    close(rect.y0, 0.1);
    close(rect.y1, 0.6);
  });

  it('width keeps the box width and the image ratio, pinned at the anchor', () => {
    // Box 2 wide; ratio 4, so height 0.5; anchored at the bottom: the image's bottom edge is the box's bottom edge.
    const rect = imageRect(spec({ fit: 'width', anchor: { x: 0.5, y: 1 } }), ASPECT);
    close(rect.x0, 0);
    close(rect.x1, 2);
    close(rect.y1, 1);
    close(rect.y0, 0.5);
  });

  it('height keeps the box height and the image ratio, pinned left or right', () => {
    const tall = spec({ width: 100, height: 400, fit: 'height', bounds: { x0: 0, y0: 0, x1: 0.5, y1: 1 } });
    const left = imageRect({ ...tall, anchor: { x: 0, y: 0.5 } }, ASPECT);
    close(left.x0, 0);
    close(left.x1, 0.25);
    const right = imageRect({ ...tall, anchor: { x: 1, y: 0.5 } }, ASPECT);
    close(right.x1, 1);
    close(right.x0, 0.75);
  });

  it('cover covers the whole box and keeps the ratio', () => {
    // Box 2 x 1 (ratio 2); image ratio 4 is wider, so the height is the box's and the width is 4, centred.
    const rect = imageRect(spec({ fit: 'cover' }), ASPECT);
    close(rect.y0, 0);
    close(rect.y1, 1);
    close(rect.x1 - rect.x0, 4);
    close((rect.x0 + rect.x1) / 2, 1);
    // An image narrower than the box keeps the box width.
    const narrow = imageRect(spec({ fit: 'cover', width: 100, height: 100 }), ASPECT);
    close(narrow.x1 - narrow.x0, 2);
    close(narrow.y1 - narrow.y0, 2);
  });

  it('the anchor is the centre by default', () => {
    const rect = imageRect(spec({ fit: 'width', bounds: { x0: 0, y0: 0, x1: 1, y1: 2 } }), ASPECT);
    close((rect.y0 + rect.y1) / 2, 1);
  });
});
