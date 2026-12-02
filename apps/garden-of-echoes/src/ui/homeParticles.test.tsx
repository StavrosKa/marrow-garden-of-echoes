/**
 * @vitest-environment jsdom
 */
// The floating dust and fireflies of Home (art-and-theme Req 6.6; design 5b).
import { render } from '@testing-library/react';
import { useRef, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createField, HOME_PARTICLES, particleCount, stepField, useHomeParticles } from './homeParticles';

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe('the Home particle field (art-and-theme 3.4)', () => {
  it('6.6: about one particle per 9000 px², capped', () => {
    expect(HOME_PARTICLES.areaPerParticle).toBe(9000);
    expect(particleCount(360, 740)).toBe(Math.round((360 * 740) / 9000));
    expect(particleCount(1280, 720)).toBe(Math.round((1280 * 720) / 9000));
    expect(particleCount(3840, 2160)).toBe(HOME_PARTICLES.maxCount);
    expect(createField(1280, 720, seeded(1)).particles).toHaveLength(particleCount(1280, 720));
  });

  it('6.6: radius, speed, opacity and sway phase vary, and the larger ones are faster', () => {
    const { particles } = createField(1280, 720, seeded(2));
    expect(new Set(particles.map((p) => p.r.toFixed(3))).size).toBeGreaterThan(10);
    expect(new Set(particles.map((p) => p.alpha.toFixed(3))).size).toBeGreaterThan(10);
    expect(new Set(particles.map((p) => p.phase.toFixed(3))).size).toBeGreaterThan(10);
    const bySize = [...particles].sort((a, b) => a.r - b.r);
    for (let i = 1; i < bySize.length; i += 1) expect((bySize[i]?.speed ?? 0) >= (bySize[i - 1]?.speed ?? 0)).toBe(true);
    expect(particles.some((p) => p.firefly)).toBe(true);
    expect(particles.some((p) => !p.firefly)).toBe(true);
  });

  it('6.6: the particles drift on a sine and wrap at the edges, never leaving the window for good', () => {
    const field = createField(400, 300, seeded(3));
    let wrapped = false;
    for (let step = 0; step < 3000; step += 1) {
      const before = field.particles.map((p) => p.y);
      stepField(field, 50);
      field.particles.forEach((p, i) => {
        if (p.y > (before[i] ?? 0)) wrapped = true;
        expect(p.y).toBeGreaterThanOrEqual(-p.r - 1e-9);
        expect(p.y).toBeLessThanOrEqual(300 + p.r + 1e-9);
        expect(p.x).toBeGreaterThanOrEqual(-p.r - 1e-9);
        expect(p.x).toBeLessThanOrEqual(400 + p.r + 1e-9);
        expect(Math.abs(p.x - p.baseX) <= p.sway + 1e-9 || p.x < 0 || p.x > 400 - p.sway).toBe(true);
      });
    }
    expect(wrapped).toBe(true);
  });

  it('6.6: a long step (a tab that was hidden) moves no further than the longest step', () => {
    const a = createField(400, 300, seeded(4));
    const b = createField(400, 300, seeded(4));
    stepField(a, 60000);
    stepField(b, HOME_PARTICLES.maxStepMs);
    expect(a.particles.map((p) => p.y)).toEqual(b.particles.map((p) => p.y));
  });
});

class FakeContext {
  arcs = 0;
  clears = 0;
  globalAlpha = 1;
  fillStyle = '';
  setTransform(): void {}
  clearRect(): void {
    this.clears += 1;
  }
  beginPath(): void {}
  arc(): void {
    this.arcs += 1;
  }
  fill(): void {}
}

function Probe(): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useHomeParticles(ref);
  return <canvas ref={ref} />;
}

describe('useHomeParticles (art-and-theme 3.4)', () => {
  const globals = globalThis as { CanvasRenderingContext2D?: unknown };
  let ctx: FakeContext;
  let frames: Array<(now: number) => void>;

  const setReduced = (reduce: boolean): void => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: reduce, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  };

  beforeEach(() => {
    ctx = new FakeContext();
    frames = [];
    globals.CanvasRenderingContext2D = class {};
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as unknown as HTMLCanvasElement['getContext']);
    vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
    vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete globals.CanvasRenderingContext2D;
  });

  const runFrames = (count: number): void => {
    for (let i = 0; i < count; i += 1) frames.shift()?.(i * 16);
  };

  it('6.6: draws the particles in the canvas, sized by the pixel ratio capped at 2', () => {
    setReduced(false);
    Object.defineProperty(window, 'devicePixelRatio', { value: 3, configurable: true });
    const { container } = render(<Probe />);
    runFrames(3);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(900 * HOME_PARTICLES.maxRatio);
    expect(canvas.height).toBe(600 * HOME_PARTICLES.maxRatio);
    expect(ctx.arcs).toBeGreaterThan(0);
  });

  it('6.6: under prefers-reduced-motion nothing runs and nothing is drawn', () => {
    setReduced(true);
    render(<Probe />);
    runFrames(3);
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
    expect(ctx.arcs).toBe(0);
  });

  it('6.6: while the tab is hidden the frames draw nothing', () => {
    setReduced(false);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    render(<Probe />);
    runFrames(5);
    expect(ctx.arcs).toBe(0);
    hidden.mockReturnValue(false);
    runFrames(2);
    expect(ctx.arcs).toBeGreaterThan(0);
  });
});
