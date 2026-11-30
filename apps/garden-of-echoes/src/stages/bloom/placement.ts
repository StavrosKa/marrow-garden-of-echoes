// Where the drawing area and the controls go (bloom-garden design section 7.4; requirements 1.5, 1.6). Pure.
//
// The area is a rectangle on the Bloom layer. It is usable when one active wrist reaches all of it (owner decision of
// 2026-11-30): a grid of probe discs covering its screen rectangle, each expanded by the parallax margin, passes the same
// isSlotUsable check that a target slot passes, for that one wrist. The candidates are tried largest first. Control slots
// whose largest hit circle, expanded by the margin, would touch the chosen area are left out before the controls are placed.
import { isSlotUsable, type Mapping, type Tuning, type Vec2, type WristId } from 'marrow/core';
import { depthScale, parallaxMargin, worldToScreen, type LayerRef, type ProjectionFrame, type View, type WorldPoint } from 'world-view';
import type { AreaSpec } from './content';

type WristGrids = Parameters<typeof isSlotUsable>[1];

/** The side of one probe cell, in screen units (height 1): finer than a comfort cell, so no gap between probes is missed. */
const PROBE_SPACING = 0.04;

/** A drawing area on its layer: the rectangle in world units, and the layer. */
export interface AreaRect extends AreaSpec {
  readonly layer: LayerRef;
}

export interface ReachInput {
  readonly grids: WristGrids;
  readonly activeWrists: readonly WristId[];
  readonly mapping: Mapping;
  readonly frame: ProjectionFrame;
  readonly travel: number;
  readonly core: Tuning;
}

export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The area's rectangle on screen for a view, or null when its layer is culled. */
export function areaScreen(area: AreaRect, view: View, frame: ProjectionFrame): ScreenRect | null {
  const a = worldToScreen({ x: area.x, y: area.y, ...area.layer }, view, frame);
  const b = worldToScreen({ x: area.x + area.w, y: area.y + area.h, ...area.layer }, view, frame);
  if (a === null || b === null) return null;
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
}

/** The probe centres covering a screen rectangle, and the probe radius (half the diagonal of a probe cell). */
export function probesOf(rect: ScreenRect): { centres: Vec2[]; radius: number } {
  const nx = Math.max(1, Math.ceil(rect.w / PROBE_SPACING));
  const ny = Math.max(1, Math.ceil(rect.h / PROBE_SPACING));
  const cw = rect.w / nx;
  const ch = rect.h / ny;
  const centres: Vec2[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) centres.push({ x: rect.x + (i + 0.5) * cw, y: rect.y + (j + 0.5) * ch });
  }
  return { centres, radius: Math.hypot(cw, ch) / 2 };
}

/** The wrist that reaches the whole area at every allowed head offset, or null (Req 1.5). */
export function areaReachedBy(area: AreaRect, input: ReachInput): WristId | null {
  const rect = areaScreen(area, { travel: input.travel, head: { x: 0, y: 0 } }, input.frame);
  if (rect === null) return null;
  const { centres, radius } = probesOf(rect);
  const m = parallaxMargin(input.frame.sceneScale, input.frame.aspect);
  for (const wrist of input.activeWrists) {
    const grid = input.grids[wrist];
    if (grid === undefined) continue;
    const one: WristGrids = { [wrist]: grid };
    if (centres.every((c) => isSlotUsable(c, one, input.mapping, radius, m, input.core) === wrist)) return wrist;
  }
  return null;
}

/** The first area candidate, largest first, that one wrist reaches whole; null when none does (Req 1.6). */
export function chooseArea(candidates: readonly AreaSpec[], layer: LayerRef, input: ReachInput): AreaRect | null {
  for (const spec of candidates) {
    const area: AreaRect = { ...spec, layer };
    if (areaReachedBy(area, input) !== null) return area;
  }
  return null;
}

/**
 * The control slots that keep clear of the area: their largest hit circle (hitRadiusMax at the layer's depth scale),
 * expanded by the parallax margin, does not touch the area's screen rectangle expanded by the same margin (Req 1.5).
 */
export function controlsClearOf(area: AreaRect, slots: readonly WorldPoint[], input: ReachInput): WorldPoint[] {
  const view: View = { travel: input.travel, head: { x: 0, y: 0 } };
  const rect = areaScreen(area, view, input.frame);
  if (rect === null) return [];
  const m = parallaxMargin(input.frame.sceneScale, input.frame.aspect);
  const reach = input.core.hitRadiusMax * depthScale(area.layer, input.travel) + 2 * m;
  return slots.filter((slot) => {
    const c = worldToScreen(slot, view, input.frame);
    if (c === null) return false;
    const dx = Math.max(rect.x - c.x, 0, c.x - (rect.x + rect.w));
    const dy = Math.max(rect.y - c.y, 0, c.y - (rect.y + rect.h));
    return Math.hypot(dx, dy) > reach;
  });
}

/** A point of the area in garden coordinates (0..1 across it), from a world point of its layer (design section 7.3). */
export function gardenPointOf(area: AreaRect, world: { readonly x: number; readonly y: number }): readonly [number, number] {
  return [(world.x - area.x) / area.w, (world.y - area.y) / area.h];
}
