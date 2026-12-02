// The will-o'-the-wisp pointer (art-and-motion.md, "The interface is part of the costume"; art-and-theme Req 5.6). Each valid
// pointer, in camera play and in simulated input, is a bone core with a lanternWarm halo and a thin night outline, and a short
// trail of its last positions that fades. Reduced motion has no trail. The stage paints the items with paintLayer, so no React
// render runs per frame; the trail is a few elements per pointer.
import type { MotionLevel, PointerInput, Vec2 } from 'marrow/core';
import type { LayerItem } from './cameraLayer';
import { theme } from './theme';

/** The number of earlier positions kept per pointer for the trail. */
export const WISP_TRAIL_POINTS = 5;
/** The diameter of the halo, in play-area heights; the core is a third of it. */
const HALO = 0.05;
const CORE_SHARE = 0.32;
/** The largest trail dot, in play-area heights, and the opacity of the newest one. */
const TRAIL_DOT = 0.018;
const TRAIL_ALPHA = 0.55;
const PERCENT = 100;

/** The recent positions of each pointer, newest last, keyed by its wrist. */
export type WispTrails = ReadonlyMap<string, readonly Vec2[]>;

export const NO_TRAILS: WispTrails = new Map();

/** A token as rgba() at an alpha. */
function rgba(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha.toFixed(3)})`;
}

/** A disc of the given diameter (play-area heights) centred on a point of the play area. */
function discAt(at: Vec2, diameter: number, aspect: number): Record<string, string> {
  return {
    position: 'absolute',
    left: `${(at.x / aspect) * PERCENT}%`,
    top: `${at.y * PERCENT}%`,
    width: `${(diameter * PERCENT) / aspect}%`,
    height: `${diameter * PERCENT}%`,
    transform: 'translate(-50%, -50%)',
    'border-radius': '50%',
    'pointer-events': 'none',
  };
}

/**
 * The trails after this frame: each valid pointer adds its position and keeps the last WISP_TRAIL_POINTS; a pointer that is not
 * valid loses its trail, so a hand that comes back starts a new one. Reduced motion keeps no trail at all.
 */
export function stepWispTrails(trails: WispTrails, pointers: readonly PointerInput[], motion: MotionLevel): WispTrails {
  const next = new Map<string, readonly Vec2[]>();
  if (motion === 'reduced') return next;
  for (const pointer of pointers) {
    if (!pointer.valid) continue;
    const key = pointer.wrist ?? 'pointer';
    const before = trails.get(key) ?? [];
    next.set(key, [...before, pointer.pos].slice(-WISP_TRAIL_POINTS));
  }
  return next;
}

/** The elements of the wisps for this frame: the trail of each pointer, oldest first, then its halo and core on top. */
export function wispItems(pointers: readonly PointerInput[], trails: WispTrails, aspect: number): LayerItem[] {
  const items: LayerItem[] = [];
  for (const pointer of pointers) {
    if (!pointer.valid) continue;
    const key = pointer.wrist ?? 'pointer';
    // The trail: the earlier positions (the last one is the pointer itself), smaller and fainter the older they are.
    const earlier = (trails.get(key) ?? []).slice(0, -1);
    earlier.forEach((at, index) => {
      const share = (index + 1) / (earlier.length + 1);
      items.push({
        key: `wisp-${key}-trail-${index}`,
        attributes: { 'data-wisp-trail': key, 'aria-hidden': 'true' },
        style: { ...discAt(at, TRAIL_DOT * share, aspect), background: rgba(theme.lanternWarm, TRAIL_ALPHA * share) },
      });
    });
    items.push({
      key: `wisp-${key}`,
      attributes: { 'data-wisp': key, 'aria-hidden': 'true' },
      style: {
        ...discAt(pointer.pos, HALO, aspect),
        background: `radial-gradient(circle, ${rgba(theme.lanternGlow, 0.95)} 0%, ${rgba(theme.lanternWarm, 0.7)} 30%, ${rgba(theme.lanternWarm, 0.25)} 55%, ${rgba(theme.lanternWarm, 0)} 72%)`,
      },
    });
    items.push({
      key: `wisp-${key}-core`,
      attributes: { 'data-wisp-core': key, 'aria-hidden': 'true' },
      style: {
        ...discAt(pointer.pos, HALO * CORE_SHARE, aspect),
        background: theme.bone,
        // The thin night outline keeps the wisp visible over the bright colours of Bloom.
        'box-shadow': `0 0 0 1px ${theme.night}`,
      },
    });
  }
  return items;
}
