// The floating dust and fireflies of Home (art-and-theme Req 6.6; design 5b), after the owner's idea: one 2D canvas, about
// one particle per 9000 px² of the window with a cap, each with a random radius, speed, opacity and sway phase, the larger
// ones faster so they read as nearer, rising slowly on a sine and wrapping at the edges. The field is pure and in CSS pixels;
// the hook in Home sizes the canvas by the device pixel ratio (at most 2), rebuilds the field on resize, runs it with
// requestAnimationFrame, stops while the tab is hidden and never starts under prefers-reduced-motion: reduce.
import { useEffect, type RefObject } from 'react';
import { theme } from './theme';

/** Tune values, except the density and the ratio cap, which are the owner's (2026-12-02). */
export const HOME_PARTICLES = Object.freeze({
  /** One particle per this many CSS px² of the window. */
  areaPerParticle: 9000,
  /** The cap on the count, so a large screen stays light. */
  maxCount: 120,
  /** The pixel ratio of the canvas is capped at 2. */
  maxRatio: 2,
  radiusMin: 0.6,
  radiusMax: 2.6,
  /** Rise speed in CSS px per second, for the smallest and the largest radius. */
  speedMin: 6,
  speedMax: 26,
  alphaMin: 0.2,
  alphaMax: 0.75,
  /** Sideways sway in CSS px, and its angular rate in radians per second. */
  swayMin: 4,
  swayMax: 16,
  swayRateMin: 0.25,
  swayRateMax: 0.7,
  /** One particle in this many is a firefly (warm, twinkling); the rest are dust. */
  fireflyEvery: 6,
  /** The longest step, in ms, so a frame after a hidden tab does not jump. */
  maxStepMs: 100,
});

export interface HomeParticle {
  /** The x the sway is around, and the current x and y, in CSS px. */
  baseX: number;
  x: number;
  y: number;
  readonly r: number;
  readonly speed: number;
  readonly alpha: number;
  phase: number;
  readonly sway: number;
  readonly swayRate: number;
  readonly firefly: boolean;
}

export interface HomeField {
  readonly width: number;
  readonly height: number;
  readonly particles: readonly HomeParticle[];
}

const TAU = 2 * Math.PI;
const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** The number of particles for a window: one per areaPerParticle px², at most maxCount. */
export function particleCount(width: number, height: number): number {
  return Math.max(0, Math.min(HOME_PARTICLES.maxCount, Math.round((width * height) / HOME_PARTICLES.areaPerParticle)));
}

/** A new field for a window of this CSS size. */
export function createField(width: number, height: number, random: () => number): HomeField {
  const p = HOME_PARTICLES;
  const particles: HomeParticle[] = [];
  const count = particleCount(width, height);
  for (let i = 0; i < count; i += 1) {
    const size = random();
    const x = random() * width;
    particles.push({
      baseX: x,
      x,
      y: random() * height,
      r: lerp(p.radiusMin, p.radiusMax, size),
      // Larger is faster, so the field has depth.
      speed: lerp(p.speedMin, p.speedMax, size),
      alpha: lerp(p.alphaMin, p.alphaMax, random()),
      phase: random() * TAU,
      sway: lerp(p.swayMin, p.swayMax, random()),
      swayRate: lerp(p.swayRateMin, p.swayRateMax, random()),
      firefly: i % p.fireflyEvery === 0,
    });
  }
  return { width, height, particles };
}

/** Moves the field by a step: each particle rises, sways on its sine and wraps at the edges. */
export function stepField(field: HomeField, dtMs: number): void {
  const dt = Math.min(Math.max(0, dtMs), HOME_PARTICLES.maxStepMs) / 1000;
  for (const particle of field.particles) {
    particle.y -= particle.speed * dt;
    particle.phase = (particle.phase + particle.swayRate * dt) % TAU;
    if (particle.y < -particle.r) particle.y += field.height + 2 * particle.r;
    if (particle.y > field.height + particle.r) particle.y -= field.height + 2 * particle.r;
    let x = particle.baseX + particle.sway * Math.sin(particle.phase);
    const span = field.width + 2 * particle.r;
    if (x < -particle.r) x += span;
    if (x > field.width + particle.r) x -= span;
    particle.x = x;
  }
}

/** A #RRGGBB token as an rgb() string, made once per colour. */
function rgbOf(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
}

/** Paints the field: dust as small bone dots, fireflies as warm dots with a soft glow that twinkles with the sway. */
export function paintField(ctx: CanvasRenderingContext2D, field: HomeField, ratio: number): void {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, field.width, field.height);
  for (const particle of field.particles) {
    const twinkle = particle.firefly ? 0.6 + 0.4 * Math.sin(particle.phase * 3) : 1;
    if (particle.firefly) {
      ctx.globalAlpha = particle.alpha * twinkle * 0.3;
      ctx.fillStyle = GLOW;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.r * 3.5, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = particle.alpha * twinkle;
    ctx.fillStyle = particle.firefly ? FIREFLY : DUST;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const DUST = rgbOf(theme.bone);
const FIREFLY = rgbOf(theme.lanternGlow);
const GLOW = rgbOf(theme.lanternWarm);

/** Whether the system asks for reduced motion. Without matchMedia (tests), it is taken as no preference. */
function reducedQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
}

/**
 * Runs the particles of Home on `canvasRef`. Nothing runs where there is no 2D canvas (jsdom) or under reduced motion; a
 * change of the preference starts or stops it, and the canvas is cleared when it stops.
 */
export function useHomeParticles(canvasRef: RefObject<HTMLCanvasElement | null>, random: () => number = Math.random): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null || typeof CanvasRenderingContext2D === 'undefined') return undefined;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return undefined;
    const query = reducedQuery();
    let field: HomeField | null = null;
    let ratio = 1;
    let handle = 0;
    let last: number | null = null;
    let running = false;

    const rebuild = (): void => {
      ratio = Math.min(window.devicePixelRatio || 1, HOME_PARTICLES.maxRatio);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      field = createField(width, height, random);
    };
    const frame = (now: number): void => {
      if (!running) return;
      handle = window.requestAnimationFrame(frame);
      // A hidden tab runs no frames; the first one back starts from a zero step, so nothing jumps.
      if (document.hidden || field === null) {
        last = null;
        return;
      }
      const dt = last === null ? 0 : now - last;
      last = now;
      stepField(field, dt);
      paintField(ctx, field, ratio);
    };
    const start = (): void => {
      if (running) return;
      running = true;
      last = null;
      rebuild();
      handle = window.requestAnimationFrame(frame);
    };
    const stop = (): void => {
      running = false;
      window.cancelAnimationFrame(handle);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    const onResize = (): void => {
      if (running) rebuild();
    };
    const onPreference = (): void => {
      if (query?.matches === true) stop();
      else start();
    };
    onPreference();
    window.addEventListener('resize', onResize);
    query?.addEventListener('change', onPreference);
    return () => {
      stop();
      window.removeEventListener('resize', onResize);
      query?.removeEventListener('change', onPreference);
    };
  }, [canvasRef, random]);
}
