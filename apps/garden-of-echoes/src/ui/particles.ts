// The particles of the game (art-and-theme Req 6.3, 6.4, 6.5; design 5b): fireflies in slow curves around the lit lanterns
// and dust and candle motes rising above the lit candles of the hall. Pure: a fixed pool is made once, and each frame writes
// the position, size and alpha of every particle in place from the shared animation time (scene/ambient.ts), so Pause, a
// hidden tab and the tracking hold freeze them and Gentle slows them. A particle inside the hit circle of an active target is
// not drawn, so no dot ever hides what the player reaches for. Positions are in play-area units: y from 0 to 1 down the height,
// x from 0 to the aspect.
import type { Vec2 } from 'marrow/core';

/** The caps per scene (art-and-motion.md, "Ambient motion budget"). Rule: change only with the owner's approval. */
export const PARTICLE_CAP = Object.freeze({ fireflies: 16, motes: 16 });

/** Tune values. */
export const PARTICLE_TUNING = Object.freeze({
  /** Fireflies per lit lantern, so four lanterns fill the cap. */
  firefliesPerLantern: 4,
  /** Motes per lit candle. */
  motesPerCandle: 3,
  /** The orbit of a firefly, in hit radii of its lantern: the steering's 1.3 to 2.2 (owner's choice, 2026-12-02). */
  orbitMin: 1.3,
  orbitMax: 2.2,
  /** A firefly's turn around its lantern, in animation ms (slow), and the vertical squash of its curve. */
  orbitMsMin: 9000,
  orbitMsMax: 16000,
  orbitSquash: 0.55,
  /** A firefly's dot, in play-area heights, and its twinkle period. */
  fireflySizeMin: 0.0035,
  fireflySizeMax: 0.0065,
  twinkleMsMin: 1800,
  twinkleMsMax: 3600,
  /** A mote rises this far above its candle, in play-area heights, over its period, swaying sideways by `moteSway`. */
  moteRise: 0.16,
  moteSway: 0.012,
  moteMsMin: 7000,
  moteMsMax: 12000,
  moteSizeMin: 0.002,
  moteSizeMax: 0.004,
});

/** What a particle circles or rises from: its point on the screen and a reach (a hit radius for a lantern). */
export interface ParticleAnchor {
  x: number;
  y: number;
  r: number;
}

/** A hit circle of an active target on the screen. */
export interface ActiveCircle {
  readonly centre: Vec2;
  readonly radius: number;
}

/** The fixed values of one particle, drawn once from the random source. */
interface Seed {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
}

/** One particle as it is drawn this frame. `visible` is false when it has no anchor or would fall in an active hit circle. */
export interface ParticleDraw {
  x: number;
  y: number;
  size: number;
  alpha: number;
  visible: boolean;
}

export interface ParticlePool {
  readonly kind: 'fireflies' | 'motes';
  readonly seeds: readonly Seed[];
  readonly out: readonly ParticleDraw[];
}

const TAU = 2 * Math.PI;
const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** A pool of `count` particles of one kind, with their fixed values from `random` (0 to 1). */
export function createPool(kind: ParticlePool['kind'], count: number, random: () => number): ParticlePool {
  const seeds: Seed[] = [];
  const out: ParticleDraw[] = [];
  for (let i = 0; i < count; i += 1) {
    seeds.push({ a: random(), b: random(), c: random(), d: random(), e: random() });
    out.push({ x: 0, y: 0, size: 0, alpha: 0, visible: false });
  }
  return { kind, seeds, out };
}

function insideAny(x: number, y: number, circles: readonly ActiveCircle[]): boolean {
  for (const circle of circles) {
    const dx = x - circle.centre.x;
    const dy = y - circle.centre.y;
    if (dx * dx + dy * dy <= circle.radius * circle.radius) return true;
  }
  return false;
}

/** A firefly's place on its curve around the anchor, at 1.3 to 2.2 hit radii, and its twinkle. */
function placeFirefly(seed: Seed, anchor: ParticleAnchor, timeMs: number, out: ParticleDraw): void {
  const t = PARTICLE_TUNING;
  const period = lerp(t.orbitMsMin, t.orbitMsMax, seed.a);
  const direction = seed.b < 0.5 ? -1 : 1;
  const angle = seed.c * TAU + (direction * TAU * timeMs) / period;
  // The orbit breathes in and out on a second, slower curve, inside the steering's range.
  const middle = (t.orbitMin + t.orbitMax) / 2;
  const breadth = (t.orbitMax - t.orbitMin) / 2;
  const orbit = middle + breadth * Math.sin(seed.d * TAU + (TAU * timeMs) / (period * 1.7));
  out.x = anchor.x + Math.cos(angle) * orbit * anchor.r;
  out.y = anchor.y + Math.sin(angle) * orbit * anchor.r * t.orbitSquash;
  out.size = lerp(t.fireflySizeMin, t.fireflySizeMax, seed.e);
  const twinkle = lerp(t.twinkleMsMin, t.twinkleMsMax, seed.d);
  out.alpha = 0.55 + 0.45 * Math.sin(seed.a * TAU + (TAU * timeMs) / twinkle);
}

/** A mote rises from its candle, sways a little and fades as it goes up. */
function placeMote(seed: Seed, anchor: ParticleAnchor, timeMs: number, out: ParticleDraw): void {
  const t = PARTICLE_TUNING;
  const period = lerp(t.moteMsMin, t.moteMsMax, seed.a);
  const progress = (((timeMs / period + seed.b) % 1) + 1) % 1;
  out.x = anchor.x + (seed.c - 0.5) * anchor.r * 2 + t.moteSway * Math.sin(seed.d * TAU + progress * TAU * 1.5);
  out.y = anchor.y - anchor.r - progress * t.moteRise;
  out.size = lerp(t.moteSizeMin, t.moteSizeMax, seed.e);
  // In at the start, out towards the top, so a mote never pops.
  out.alpha = Math.min(1, progress * 5) * (1 - progress) * 0.8;
}

/**
 * Writes this frame's particles of a pool: particle i belongs to anchor i mod n (the first `anchorCount` anchors, a reused
 * array) while i is below `perAnchor` times n and the pool size, and the rest are not drawn. A particle in an active hit circle is not drawn either (Req 6.3).
 */
export function stepPool(
  pool: ParticlePool,
  anchors: readonly ParticleAnchor[],
  anchorCount: number,
  perAnchor: number,
  timeMs: number,
  active: readonly ActiveCircle[],
): void {
  const count = Math.min(anchorCount, anchors.length);
  const used = Math.min(pool.out.length, count * perAnchor);
  for (let i = 0; i < pool.out.length; i += 1) {
    const out = pool.out[i] as ParticleDraw;
    const seed = pool.seeds[i] as Seed;
    if (i >= used) {
      out.visible = false;
      continue;
    }
    const anchor = anchors[i % count] as ParticleAnchor;
    if (pool.kind === 'fireflies') placeFirefly(seed, anchor, timeMs, out);
    else placeMote(seed, anchor, timeMs, out);
    out.visible = out.alpha > 0 && !insideAny(out.x, out.y, active);
  }
}
