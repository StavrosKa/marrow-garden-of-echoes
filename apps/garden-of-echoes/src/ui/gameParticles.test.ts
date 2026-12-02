// The particle canvas of the game, with a fake 2D context (art-and-theme Req 6.3, 6.5).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { createGarden, type DrawnTarget } from '../session/stageDriver';
import type { WhisperHallContent } from '../stages/whisper-hall/content';
import { createLighting } from '../stages/whisper-hall/lighting';
import { createGameParticles, MAX_PARTICLE_RATIO, type ParticleFrame } from './gameParticles';

class FakeContext {
  readonly calls: string[] = [];
  globalAlpha = 1;
  fillStyle = '';
  clearRect(): void {
    this.calls.push('clear');
  }
  beginPath(): void {}
  arc(): void {
    this.calls.push('arc');
  }
  ellipse(): void {
    this.calls.push('ellipse');
  }
  fill(): void {}
}

function fakeCanvas(ctx: FakeContext) {
  return { clientWidth: 640, clientHeight: 360, width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

const lit: DrawnTarget = { id: 'lantern-0', shape: 'lantern', index: 0, lit: true, active: false, centre: { x: 0.6, y: 0.4 }, radius: 0.08 };

function frameOf(motion: ParticleFrame['motion'], timeMs: number, leaves = false, reveal = 0): ParticleFrame {
  return {
    targets: [lit],
    state: createGarden(loadSegments(segmentsJson)),
    frame: { aspect: 16 / 9, sceneScale: 1 },
    hall: { candles: { slots: [] } } as unknown as WhisperHallContent,
    lighting: createLighting(0),
    sessionMs: timeMs,
    timeMs,
    motion,
    leaves,
    reveal,
  };
}

const globals = globalThis as { CanvasRenderingContext2D?: unknown; devicePixelRatio?: number };

describe('the particle canvas (art-and-theme 3.3)', () => {
  beforeEach(() => {
    globals.CanvasRenderingContext2D = class {};
    globals.devicePixelRatio = 3;
  });
  afterEach(() => {
    delete globals.CanvasRenderingContext2D;
    delete globals.devicePixelRatio;
  });

  it('draws round dots around a lit lantern, at a pixel ratio of at most 2', () => {
    const ctx = new FakeContext();
    const canvas = fakeCanvas(ctx);
    const particles = createGameParticles(canvas, () => 0.5);
    particles.step(frameOf('full', 1000));
    expect(canvas.width).toBe(640 * MAX_PARTICLE_RATIO);
    expect(canvas.height).toBe(360 * MAX_PARTICLE_RATIO);
    expect(ctx.calls.filter((call) => call === 'arc').length).toBeGreaterThan(0);
    particles.dispose();
  });

  it('6.5: Reduced motion clears the canvas once and draws no particle', () => {
    const ctx = new FakeContext();
    const particles = createGameParticles(fakeCanvas(ctx), () => 0.5);
    particles.step(frameOf('full', 1000));
    ctx.calls.length = 0;
    for (let i = 0; i < 5; i += 1) particles.step(frameOf('reduced', 1000 + i * 16));
    expect(ctx.calls).toEqual(['clear']);
    particles.dispose();
  });

  it('6.8: leaves fall as oval dots in the glades, grey alone before the reveal and with a coloured tone over it after', () => {
    const ctx = new FakeContext();
    const particles = createGameParticles(fakeCanvas(ctx), () => 0.3);
    particles.step(frameOf('full', 1000, false));
    expect(ctx.calls).not.toContain('ellipse');
    ctx.calls.length = 0;
    particles.step(frameOf('full', 1000, true, 0));
    expect(ctx.calls.filter((call) => call === 'ellipse')).toHaveLength(8);
    ctx.calls.length = 0;
    particles.step(frameOf('full', 1000, true, 0.5));
    expect(ctx.calls.filter((call) => call === 'ellipse')).toHaveLength(16);
    ctx.calls.length = 0;
    particles.step(frameOf('reduced', 1016, true, 0.5));
    expect(ctx.calls).not.toContain('ellipse');
    particles.dispose();
  });

  it('6.5: Gentle draws the particles too (the slower clock is the ambient one)', () => {
    const ctx = new FakeContext();
    const particles = createGameParticles(fakeCanvas(ctx), () => 0.5);
    particles.step(frameOf('gentle', 1000));
    expect(ctx.calls.filter((call) => call === 'arc').length).toBeGreaterThan(0);
    particles.dispose();
  });
});
