// The particles of the game (art-and-theme Req 6.3, 6.4, 6.5; design 5b).
import { describe, expect, it } from 'vitest';
import type { DrawnTarget } from '../session/stageDriver';
import { activeCirclesOf, fireflyAnchors } from './gameParticles';
import { createPool, PARTICLE_CAP, PARTICLE_TUNING, stepPool, type ParticleAnchor } from './particles';

/** A seeded random source, so every run sees the same particles. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const lantern = (index: number, lit: boolean, active: boolean, x: number): DrawnTarget => ({
  id: `lantern-${index}`,
  shape: 'lantern',
  index,
  lit,
  active,
  centre: { x, y: 0.4 },
  radius: 0.08,
});

const anchorsOf = (count: number): ParticleAnchor[] => Array.from({ length: count }, () => ({ x: 0, y: 0, r: 0 }));

describe('game particles (art-and-theme 3.3)', () => {
  it('6.3: the pools are made at the caps, and never draw more than the cap', () => {
    const fireflies = createPool('fireflies', PARTICLE_CAP.fireflies, seeded(1));
    const motes = createPool('motes', PARTICLE_CAP.motes, seeded(2));
    expect(PARTICLE_CAP).toEqual({ fireflies: 16, motes: 16 });
    expect(fireflies.out).toHaveLength(16);
    expect(motes.out).toHaveLength(16);
    const anchors = anchorsOf(16);
    for (const anchor of anchors) Object.assign(anchor, { x: 0.8, y: 0.5, r: 0.05 });
    stepPool(fireflies, anchors, 16, PARTICLE_TUNING.firefliesPerLantern, 1000, []);
    expect(fireflies.out.filter((dot) => dot.visible).length).toBeLessThanOrEqual(16);
  });

  it('6.3: fireflies circle only lit lanterns, at 1.3 to 2.2 hit radii', () => {
    const targets = [lantern(0, true, false, 0.6), lantern(1, false, true, 0.9), lantern(2, true, false, 1.2)];
    const anchors = anchorsOf(PARTICLE_CAP.fireflies);
    const count = fireflyAnchors(targets, anchors);
    expect(count).toBe(2);
    const pool = createPool('fireflies', PARTICLE_CAP.fireflies, seeded(3));
    for (let t = 0; t < 60000; t += 731) {
      stepPool(pool, anchors, count, PARTICLE_TUNING.firefliesPerLantern, t, []);
      pool.out.forEach((dot, i) => {
        if (i >= count * PARTICLE_TUNING.firefliesPerLantern) {
          expect(dot.visible).toBe(false);
          return;
        }
        const anchor = anchors[i % count] as ParticleAnchor;
        const dx = (dot.x - anchor.x) / anchor.r;
        const dy = (dot.y - anchor.y) / (anchor.r * PARTICLE_TUNING.orbitSquash);
        const orbit = Math.hypot(dx, dy);
        expect(orbit).toBeGreaterThanOrEqual(PARTICLE_TUNING.orbitMin - 1e-9);
        expect(orbit).toBeLessThanOrEqual(PARTICLE_TUNING.orbitMax + 1e-9);
      });
    }
  });

  it('6.3: no particle is drawn inside the hit circle of an active target', () => {
    const lit = lantern(0, true, false, 0.7);
    const active = lantern(1, false, true, 0.82);
    const circles = activeCirclesOf([lit, active]);
    expect(circles).toHaveLength(1);
    const anchors = anchorsOf(PARTICLE_CAP.fireflies);
    const count = fireflyAnchors([lit, active], anchors);
    const pool = createPool('fireflies', PARTICLE_CAP.fireflies, seeded(4));
    let hidden = 0;
    for (let t = 0; t < 120000; t += 397) {
      stepPool(pool, anchors, count, PARTICLE_TUNING.firefliesPerLantern, t, circles);
      for (const dot of pool.out) {
        const inside = Math.hypot(dot.x - 0.82, dot.y - 0.4) <= 0.08;
        if (inside) {
          expect(dot.visible).toBe(false);
          hidden += 1;
        }
      }
    }
    // The case was met: some fireflies of the lit lantern did pass through the active one's circle.
    expect(hidden).toBeGreaterThan(0);
  });

  it('6.4: the same animation time gives the same particles, so a frozen clock freezes them', () => {
    const anchors = anchorsOf(4);
    Object.assign(anchors[0] as ParticleAnchor, { x: 0.5, y: 0.6, r: 0.02 });
    const pool = createPool('motes', PARTICLE_CAP.motes, seeded(5));
    stepPool(pool, anchors, 1, PARTICLE_TUNING.motesPerCandle, 4321, []);
    const before = JSON.stringify(pool.out);
    for (let i = 0; i < 5; i += 1) stepPool(pool, anchors, 1, PARTICLE_TUNING.motesPerCandle, 4321, []);
    expect(JSON.stringify(pool.out)).toBe(before);
    stepPool(pool, anchors, 1, PARTICLE_TUNING.motesPerCandle, 4821, []);
    expect(JSON.stringify(pool.out)).not.toBe(before);
  });

  it('6.3: motes rise from their candle, fade in and out, and stay above it', () => {
    const anchors = anchorsOf(2);
    Object.assign(anchors[0] as ParticleAnchor, { x: 0.5, y: 0.6, r: 0.02 });
    const pool = createPool('motes', PARTICLE_CAP.motes, seeded(6));
    for (let t = 0; t < 30000; t += 211) {
      stepPool(pool, anchors, 1, PARTICLE_TUNING.motesPerCandle, t, []);
      pool.out.forEach((dot, i) => {
        if (i >= PARTICLE_TUNING.motesPerCandle) return expect(dot.visible).toBe(false);
        expect(dot.y).toBeLessThanOrEqual(0.6 - 0.02 + 1e-9);
        expect(dot.y).toBeGreaterThanOrEqual(0.6 - 0.02 - PARTICLE_TUNING.moteRise - 1e-9);
        expect(dot.alpha).toBeGreaterThanOrEqual(0);
        expect(dot.alpha).toBeLessThanOrEqual(1);
        return undefined;
      });
    }
  });

  it('6.3: with no anchor nothing is drawn', () => {
    const pool = createPool('fireflies', PARTICLE_CAP.fireflies, seeded(7));
    stepPool(pool, anchorsOf(16), 0, PARTICLE_TUNING.firefliesPerLantern, 1000, []);
    expect(pool.out.every((dot) => !dot.visible)).toBe(true);
  });

  it('6.3: a frame reuses the pool and the anchors: the objects are the same after a step', () => {
    const anchors = anchorsOf(PARTICLE_CAP.fireflies);
    const firstAnchor = anchors[0];
    const pool = createPool('fireflies', PARTICLE_CAP.fireflies, seeded(8));
    const firstDot = pool.out[0];
    fireflyAnchors([lantern(0, true, false, 0.6)], anchors);
    stepPool(pool, anchors, 1, PARTICLE_TUNING.firefliesPerLantern, 500, []);
    expect(anchors[0]).toBe(firstAnchor);
    expect(pool.out[0]).toBe(firstDot);
  });
});
