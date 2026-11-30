// The saved garden on Home (bloom-garden design section 8.5; requirement 8.1). The plants are drawn fully grown, in garden
// coordinates, with the same plant paths as the stage (bloomDecor.ts), in a small framed picture. It is an image with an
// accessible name; the buttons beside it are the way in.
import type { ReactElement } from 'react';
import type { Garden } from '../stages/bloom/garden';
import { growPlant } from '../stages/bloom/plant';
import { textOf } from './copyLookup';
import { plantShapes, type Projector } from './bloomDecor';
import { theme } from './theme';

/** The width of the picture for a height of 1: about the shape of the largest drawing area. */
const WIDTH = 1.6;
/** Room around the garden, so blooms at the edge are not cut (plantMargin is 0.06 of the area's width). */
const PAD = 0.1;

const project: Projector = { at: (p) => ({ x: p[0] * WIDTH, y: p[1] }), unit: WIDTH };

export interface GardenPreviewProps {
  readonly garden: Garden;
}

export function GardenPreview({ garden }: GardenPreviewProps): ReactElement {
  const shapes = garden.strokes.flatMap((stroke, i) =>
    plantShapes(i, growPlant(stroke.points, stroke.seed, stroke.colour), 1, 1, project, stroke.points.map((p) => `${p[0]},${p[1]}`).join(' ')),
  );
  return (
    <svg
      className="garden-preview"
      role="img"
      aria-label={textOf('home.preview')}
      data-testid="garden-preview"
      viewBox={`${-PAD} ${-PAD} ${WIDTH + 2 * PAD} ${1 + 2 * PAD}`}
      style={{ width: 'min(32rem, 90vw)', background: theme.night, borderRadius: '16px', border: `1px solid ${theme.lanternWarm}59` }}
    >
      {shapes.map((shape) => (
        <path key={shape.key} d={shape.d} {...shape.attributes} />
      ))}
    </svg>
  );
}
