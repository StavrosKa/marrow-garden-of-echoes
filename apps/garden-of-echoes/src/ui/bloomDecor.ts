// The picture of Bloom in the DOM (bloom-garden design sections 4 and 8.2; requirements 1.4, 3.8, 4.7, 10.4, 10.5). Like the
// hall's decoration (hallDecor.ts), it is built from the state each frame and painted by the frame loop, so React does not
// render it, and nothing essential exists only inside the canvas. Every point is projected with world-view's worldToScreen on
// the Bloom layer and the interaction head, the same function and head that the hit areas and the stroke points use.
//
//   bloomPictureOf  SVG paths, in screen units: the drawing area patch, the plants at their growth, and the open stroke.
//   bloomMarkItems  the shape mark of each control, as LayerItems for the decor layer.
//   paintSvg        writes the paths into an <svg>, reusing the element of each key.
import type { MotionLevel } from 'marrow/core';
import { worldToScreen, type ProjectionFrame, type View, type WorldPoint } from 'world-view';
import { travelDistanceOf } from '../session/machine';
import { drawnTargetsOf, type BloomShape, type GardenState } from '../session/stageDriver';
import { colourAt, type GardenPoint } from '../stages/bloom/garden';
import { growthOf } from '../stages/bloom/growth';
import { growPlant, type Plant } from '../stages/bloom/plant';
import type { AreaRect } from '../stages/bloom/placement';
import type { LayerItem } from './cameraLayer';
import { theme } from './theme';

/** One path of the Bloom picture: its key, its `d` and its attributes. */
export interface SvgShape {
  readonly key: string;
  readonly d: string;
  readonly attributes: Readonly<Record<string, string>>;
}

const PERCENT = 100;
const DIGITS = 4;
/** Line widths, in play-area heights. */
const STEM_WIDTH = 0.005;
const STROKE_WIDTH = 0.005;
const STROKE_OUTLINE = 0.009;
const OUTLINE_WIDTH = 0.0015;
const AREA_EDGE = 0.003;
/** The patch of lit ground under the area, and its dashed outline (Req 1.4, 10.5). */
const AREA_FILL_OPACITY = 0.16;
const AREA_EDGE_OPACITY = 0.5;
const AREA_DASH = '0.012 0.01';
/** A petal sits at this share of the bloom radius from its centre, with this share as its own radius; the heart is the rest. */
const PETAL_OFFSET = 0.55;
const PETAL_RADIUS = 0.45;
const HEART_RADIUS = 0.3;
/** Blooms open over the last share of the stem's growth. */
const BLOOM_OPENS_AT = 0.6;
/** A control's mark is this share of its hit circle across. */
const MARK_SHARE = 0.9;

const f = (n: number): string => n.toFixed(DIGITS);

/** The projection of one Bloom stage: garden coordinates to screen units, and the screen size of one garden unit across. */
export interface Projector {
  readonly at: (p: GardenPoint) => { x: number; y: number } | null;
  readonly unit: number;
}

function projectorOf(area: AreaRect, view: View, frame: ProjectionFrame): Projector | null {
  const world = (p: GardenPoint): WorldPoint => ({ x: area.x + p[0] * area.w, y: area.y + p[1] * area.h, ...area.layer });
  const a = worldToScreen(world([0, 0]), view, frame);
  const b = worldToScreen(world([1, 0]), view, frame);
  if (a === null || b === null) return null;
  return { at: (p) => worldToScreen(world(p), view, frame), unit: b.x - a.x };
}

/** A polyline's path. Points that do not project are left out. */
function linePath(points: readonly { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${f(p.x)} ${f(p.y)}`).join(' ');
}

/** A circle as two arcs. */
function circlePath(cx: number, cy: number, r: number): string {
  return `M${f(cx - r)} ${f(cy)} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
}

/** The first `share` of a polyline by arc length (Req 4.7: the stem grows from its start). */
export function partialLine(points: readonly { x: number; y: number }[], share: number): { x: number; y: number }[] {
  if (points.length < 2 || share >= 1) return [...points];
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  let left = Math.max(0, share) * total;
  const out = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const piece = Math.hypot(b.x - a.x, b.y - a.y);
    if (piece >= left) {
      const t = piece === 0 ? 0 : left / piece;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      return out;
    }
    out.push(b);
    left -= piece;
  }
  return out;
}

/** The paths of one plant at its growth. The stem carries the test hooks of the plant (Req 9.3). */
export function plantShapes(index: number, plant: Plant, grow: number, alpha: number, project: Projector, points: string): SvgShape[] {
  const colour = theme[plant.colour];
  const stem = plant.stem.flatMap((p) => {
    const s = project.at(p);
    return s === null ? [] : [s];
  });
  const opacity = f(alpha);
  const shapes: SvgShape[] = [
    {
      key: `plant-${index}-stem`,
      d: linePath(partialLine(stem, grow)),
      attributes: {
        'data-testid': 'plant',
        'data-index': String(index),
        'data-points': points,
        'data-colour': plant.colour,
        'data-grow': f(grow),
        fill: 'none',
        stroke: theme.foliage,
        'stroke-width': f(STEM_WIDTH),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        opacity,
      },
    },
  ];
  // Leaves appear as the stem passes them, in their order along it.
  const shown = plant.leaves.filter((_, k) => (k + 0.5) / Math.max(plant.leaves.length, 1) <= grow);
  const leafPaths = shown.flatMap((leaf) => {
    const base = project.at(leaf.at);
    if (base === null) return [];
    const len = leaf.length * project.unit;
    const half = (leaf.width * project.unit) / 2;
    const tip = { x: base.x + Math.cos(leaf.angle) * len, y: base.y + Math.sin(leaf.angle) * len };
    const mid = { x: (base.x + tip.x) / 2, y: (base.y + tip.y) / 2 };
    const nx = -Math.sin(leaf.angle) * half * 2;
    const ny = Math.cos(leaf.angle) * half * 2;
    return [
      `M${f(base.x)} ${f(base.y)} Q${f(mid.x + nx)} ${f(mid.y + ny)} ${f(tip.x)} ${f(tip.y)} Q${f(mid.x - nx)} ${f(mid.y - ny)} ${f(base.x)} ${f(base.y)} Z`,
    ];
  });
  for (const tone of ['foliage', 'foliageLit'] as const) {
    const d = leafPaths.filter((_, k) => shown[k]?.tone === tone).join(' ');
    if (d !== '') shapes.push({ key: `plant-${index}-leaves-${tone}`, d, attributes: { fill: theme[tone], opacity } });
  }
  const open = Math.min(1, Math.max(0, (grow - BLOOM_OPENS_AT) / (1 - BLOOM_OPENS_AT)));
  if (open > 0) {
    const petals: string[] = [];
    const hearts: string[] = [];
    for (const bloom of plant.blooms) {
      const c = project.at(bloom.at);
      if (c === null) continue;
      const r = bloom.radius * project.unit * open;
      for (let p = 0; p < bloom.petals; p++) {
        const angle = bloom.turn + (p * 2 * Math.PI) / bloom.petals;
        petals.push(circlePath(c.x + Math.cos(angle) * r * PETAL_OFFSET, c.y + Math.sin(angle) * r * PETAL_OFFSET, r * PETAL_RADIUS));
      }
      hearts.push(circlePath(c.x, c.y, r * HEART_RADIUS));
    }
    // A thin night outline keeps the flower apart from what is behind it, so colour is not its only edge (Req 10.5).
    shapes.push({
      key: `plant-${index}-petals`,
      d: petals.join(' '),
      attributes: { fill: colour, stroke: theme.night, 'stroke-width': f(OUTLINE_WIDTH), opacity },
    });
    shapes.push({ key: `plant-${index}-hearts`, d: hearts.join(' '), attributes: { fill: theme.bone, opacity } });
  }
  return shapes;
}

export interface BloomPictureInput {
  readonly state: GardenState;
  readonly frame: ProjectionFrame;
  readonly motion: MotionLevel;
}

/** The paths of Bloom for this frame, in drawing order. Empty outside Bloom. */
export function bloomPictureOf({ state, frame, motion }: BloomPictureInput): SvgShape[] {
  const stage = state.stage;
  if (stage === null || stage.kind !== 'bloom') return [];
  const view: View = { travel: travelDistanceOf(state.session), head: state.view.interaction };
  const project = projectorOf(stage.area, view, frame);
  if (project === null) return [];
  const corners = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map((p) => project.at(p));
  const shapes: SvgShape[] = [];
  if (corners.every((c) => c !== null)) {
    shapes.push({
      key: 'area',
      d: `${linePath(corners as { x: number; y: number }[])} Z`,
      attributes: {
        'data-bloom': 'area',
        fill: theme.foliageLit,
        'fill-opacity': f(AREA_FILL_OPACITY),
        stroke: theme.bone,
        'stroke-opacity': f(AREA_EDGE_OPACITY),
        'stroke-width': f(AREA_EDGE),
        'stroke-dasharray': AREA_DASH,
      },
    });
  }
  const rule = stage.rule;
  rule.garden.strokes.forEach((stroke, i) => {
    const { grow, alpha } = growthOf(rule.bornAtMs[i] ?? null, rule.clockMs, motion);
    const plant = growPlant(stroke.points, stroke.seed, stroke.colour);
    const points = stroke.points.map((p) => `${p[0]},${p[1]}`).join(' ');
    shapes.push(...plantShapes(i, plant, grow, alpha, project, points));
  });
  // The open stroke, as it grows, in the colour its plant will take, over a night outline (Req 3.8, 10.5).
  const open = rule.recorder.open;
  if (open !== null && open.length >= 2) {
    const line = linePath(open.flatMap((p) => {
      const s = project.at(p);
      return s === null ? [] : [s];
    }));
    const base = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    shapes.push({ key: 'stroke-outline', d: line, attributes: { ...base, stroke: theme.night, 'stroke-width': f(STROKE_OUTLINE) } });
    shapes.push({
      key: 'stroke',
      d: line,
      attributes: { ...base, 'data-bloom': 'stroke', stroke: theme[colourAt(rule.garden.strokes.length)], 'stroke-width': f(STROKE_WIDTH) },
    });
  }
  return shapes;
}

/** The clip of each control's mark (design section 8.3). */
const MARKS: Readonly<Record<BloomShape, Record<string, string>>> = {
  draw: { 'clip-path': 'polygon(50% 0%, 64% 68%, 50% 100%, 36% 68%)' },
  stop: { 'clip-path': 'polygon(25% 25%, 75% 25%, 75% 75%, 25% 75%)' },
  undo: { 'clip-path': 'polygon(8% 50%, 45% 18%, 45% 38%, 92% 38%, 92% 62%, 45% 62%, 45% 82%)' },
  reset: { 'clip-path': 'none', 'border-radius': '50%' },
  save: { 'clip-path': 'ellipse(30% 44% at 50% 50%)' },
  resetKeep: { 'clip-path': 'polygon(12% 55%, 28% 40%, 44% 58%, 74% 22%, 90% 37%, 44% 86%)' },
  resetClear: { 'clip-path': 'polygon(20% 8%, 50% 38%, 80% 8%, 92% 20%, 62% 50%, 92% 80%, 80% 92%, 50% 62%, 20% 92%, 8% 80%, 38% 50%, 8% 20%)' },
};

/** The shape mark of each Bloom control, drawn where its hit circle is. The ring of Reset is an outline. */
export function bloomMarkItems(state: GardenState, frame: ProjectionFrame): LayerItem[] {
  if (state.stage === null || state.stage.kind !== 'bloom') return [];
  return drawnTargetsOf(state, frame, state.view.interaction).flatMap((target): LayerItem[] => {
    if (target.centre === null || !(target.shape in MARKS)) return [];
    const shape = target.shape as BloomShape;
    const colour = target.active ? theme.lanternGlow : theme.grey6;
    const size = target.radius * 2 * MARK_SHARE;
    const ring = shape === 'reset';
    return [
      {
        key: `bloom-mark-${shape}`,
        attributes: { 'data-mark': shape, 'data-for': target.id, 'data-active': target.active ? 'yes' : 'no', 'aria-hidden': 'true' },
        style: {
          position: 'absolute',
          left: `${(target.centre.x / frame.aspect) * PERCENT}%`,
          top: `${target.centre.y * PERCENT}%`,
          width: `${(size * PERCENT) / frame.aspect}%`,
          height: `${size * PERCENT}%`,
          transform: 'translate(-50%, -50%)',
          'pointer-events': 'none',
          'background-color': ring ? 'transparent' : colour,
          'box-shadow': ring ? `inset 0 0 0 0.6vmin ${colour}` : 'none',
          ...MARKS[shape],
        },
      },
    ];
  });
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Writes the shapes into the <svg>: reuses the path of each key, adds new ones in order, and removes the rest. */
export function paintSvg(svg: SVGSVGElement, shapes: readonly SvgShape[]): void {
  const existing = new Map<string, SVGPathElement>();
  for (const child of Array.from(svg.children)) {
    const key = child.getAttribute('data-key');
    if (key !== null) existing.set(key, child as SVGPathElement);
  }
  for (const shape of shapes) {
    let element = existing.get(shape.key);
    if (element === undefined) {
      element = document.createElementNS(SVG_NS, 'path');
      element.setAttribute('data-key', shape.key);
    }
    // Appending moves an existing element to the end, so the drawing order is the order of the shapes.
    svg.appendChild(element);
    existing.delete(shape.key);
    if (element.getAttribute('d') !== shape.d) element.setAttribute('d', shape.d);
    for (const [name, value] of Object.entries(shape.attributes)) element.setAttribute(name, value);
  }
  for (const stale of existing.values()) stale.remove();
}
