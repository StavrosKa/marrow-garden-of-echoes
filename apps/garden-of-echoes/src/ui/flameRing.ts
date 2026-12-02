// The flame dwell ring (art-and-motion.md, "Interface tokens"; art-and-theme Req 5.7): one look for both inputs. The track is
// bone at 25%; the arc is lanternWarm that brightens towards its glow as it fills, so the light seems to flow into the target.
// The simulated stage draws it as an SVG (DwellRing) and the camera layer as a masked conic gradient, both from this spec.
import { theme } from './theme';

/** The ring's thickness as a share of its outer radius (the SVG ring's stroke of 6 in a box of 100). */
export const FLAME_RING_THICKNESS = 0.12;

/** The colours of the ring at a progress from 0 to 1. */
export interface FlameRing {
  readonly progress: number;
  readonly track: string;
  readonly arc: string;
}

/** A 0xRRGGBB channel triple of a #RRGGBB token. */
function channels(hex: string): readonly [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** The ring at a progress: the progress clamped to 0..1, the track colour and the arc colour of this progress. */
export function flameRingOf(progress: number): FlameRing {
  const p = Math.min(1, Math.max(0, progress));
  const [r0, g0, b0] = channels(theme.lanternWarm);
  const [r1, g1, b1] = channels(theme.lanternGlow);
  const mix = (a: number, b: number): number => Math.round(a + (b - a) * p);
  const [tr, tg, tb] = channels(theme.bone);
  return { progress: p, track: `rgba(${tr}, ${tg}, ${tb}, 0.25)`, arc: `rgb(${mix(r0, r1)}, ${mix(g0, g1)}, ${mix(b0, b1)})` };
}

/** The CSS of the ring as one element: a conic gradient of the arc over the track, masked to a ring of FLAME_RING_THICKNESS. */
export function flameRingCss(ring: FlameRing): Record<string, string> {
  const degrees = (ring.progress * 360).toFixed(1);
  const inner = ((1 - FLAME_RING_THICKNESS) * 100).toFixed(1);
  const mask = `radial-gradient(farthest-side, transparent calc(${inner}% - 1px), black ${inner}%)`;
  return {
    'border-radius': '50%',
    background: `conic-gradient(${ring.arc} ${degrees}deg, ${ring.track} 0deg)`,
    mask,
    '-webkit-mask': mask,
  };
}
