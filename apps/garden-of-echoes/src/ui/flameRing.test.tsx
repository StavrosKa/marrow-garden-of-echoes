/**
 * @vitest-environment jsdom
 */
// The flame dwell ring (art-and-theme Req 5.7): one look for both inputs. The simulated stage's SVG ring and the camera layer's
// ring take their track and arc colours and their thickness from flameRingOf, and the progress value is not changed.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DwellRing } from './DwellRing';
import { FLAME_RING_THICKNESS, flameRingCss, flameRingOf } from './flameRing';
import { theme } from './theme';

const rgbOf = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff})`;
};

describe('the flame ring (art-and-theme Req 5.7)', () => {
  it('the arc runs from lanternWarm at the start to its glow when full, over a bone track at 25%', () => {
    expect(flameRingOf(0).arc).toBe(rgbOf(theme.lanternWarm));
    expect(flameRingOf(1).arc).toBe(rgbOf(theme.lanternGlow));
    expect(flameRingOf(0.5).track).toBe(rgbOf(theme.bone).replace('rgb(', 'rgba(').replace(')', ', 0.25)'));
  });

  it('keeps the progress, clamped to 0..1', () => {
    expect(flameRingOf(0.37).progress).toBe(0.37);
    expect(flameRingOf(-1).progress).toBe(0);
    expect(flameRingOf(2).progress).toBe(1);
  });

  it('the SVG ring of the simulated stage draws the track and the arc of flameRingOf, at its thickness', () => {
    for (const progress of [0, 0.4, 1]) {
      const { container, unmount } = render(<DwellRing id="t" centre={{ x: 0.8, y: 0.5 }} radius={0.1} progress={progress} aspect={16 / 9} />);
      const [track, arc] = Array.from(container.querySelectorAll('circle'));
      const ring = flameRingOf(progress);
      expect(track?.getAttribute('stroke')).toBe(ring.track);
      expect(arc?.getAttribute('stroke')).toBe(ring.arc);
      expect(Number(arc?.getAttribute('stroke-width'))).toBeCloseTo(FLAME_RING_THICKNESS * 50, 9);
      expect(Number(arc?.getAttribute('stroke-dashoffset'))).toBeCloseTo(1 - progress, 9);
      unmount();
    }
  });

  it('the camera ring is the same arc over the same track, as far round as the progress, cut to the same thickness', () => {
    const ring = flameRingOf(0.25);
    const css = flameRingCss(ring);
    expect(css.background).toBe(`conic-gradient(${ring.arc} 90.0deg, ${ring.track} 0deg)`);
    expect(css.mask).toContain(`${((1 - FLAME_RING_THICKNESS) * 100).toFixed(1)}%`);
  });
});
