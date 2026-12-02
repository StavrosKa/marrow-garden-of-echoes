// The particle canvas of the game (art-and-theme Req 6.3, 6.4, 6.5, 6.8; design 5b). The stage keeps one of these per play and
// calls `step` once per frame with the shared animation time. The anchors are the lit lanterns on the screen (fireflies) and
// the lit candles of the hall (motes); the pools, the anchor arrays and the colour strings are made once, so a frame
// allocates nothing of its own. In Reduced motion the canvas is cleared once and stays empty.
import type { MotionLevel } from 'marrow/core';
import { worldToScreen, type ProjectionFrame, type View } from 'world-view';
import { travelDistanceOf } from '../session/machine';
import { placeholderPointOf, type DrawnTarget, type GardenState } from '../session/stageDriver';
import { backDoorView } from '../stages/whisper-hall/backDoor';
import type { WhisperHallContent } from '../stages/whisper-hall/content';
import { candleLight, type HallLighting } from '../stages/whisper-hall/lighting';
import { createPool, PARTICLE_CAP, PARTICLE_TUNING, stepLeaves, stepPool, type ActiveCircle, type ParticleAnchor, type ParticlePool } from './particles';
import { theme } from './theme';

/** The pixel ratio of the canvas is capped, as the scene's is (performance-budget.md). */
export const MAX_PARTICLE_RATIO = 2;
/** The reach of a candle's motes, in play-area heights: they start just above its flame. */
const CANDLE_REACH = 0.02;
/** A dot's soft glow, as a multiple of its radius, and the glow's share of the dot's alpha. */
const GLOW_SCALE = 3;
const GLOW_ALPHA = 0.3;

export interface ParticleFrame {
  /** The targets as drawn this frame: the lit lanterns are anchors, the active ones are kept clear. */
  readonly targets: readonly DrawnTarget[];
  readonly state: GardenState;
  readonly frame: ProjectionFrame;
  readonly hall: WhisperHallContent;
  readonly lighting: HallLighting;
  /** The session time, which the candle light runs on. */
  readonly sessionMs: number;
  /** The shared animation time (scene/ambient.ts): the particles move on it. */
  readonly timeMs: number;
  readonly motion: MotionLevel;
  /** Whether leaves fall: in the two glades only (owner's choice, 2026-12-02). Default false. */
  readonly leaves?: boolean;
  /** The colour reveal, 0 to 1: the leaves are grey in the dead world and take the foliage tones with it. Default 0. */
  readonly reveal?: number;
}

export interface GameParticles {
  readonly fireflies: ParticlePool;
  readonly motes: ParticlePool;
  readonly leaves: ParticlePool;
  /** Writes this frame's particles and paints them on the canvas. */
  step(input: ParticleFrame): void;
}

const anchorsOf = (count: number): ParticleAnchor[] => Array.from({ length: count }, () => ({ x: 0, y: 0, r: 0 }));

/** The lit lanterns as anchors, written into `out`; returns how many. */
export function fireflyAnchors(targets: readonly DrawnTarget[], out: ParticleAnchor[]): number {
  let count = 0;
  for (const target of targets) {
    if (target.shape !== 'lantern' || !target.lit || target.centre === null || count >= out.length) continue;
    const anchor = out[count] as ParticleAnchor;
    anchor.x = target.centre.x;
    anchor.y = target.centre.y;
    anchor.r = target.radius;
    count += 1;
  }
  return count;
}

/** The lit candles of the hall as anchors, where hallDecor draws them, written into `out`; returns how many. */
export function moteAnchors(input: Omit<ParticleFrame, 'targets' | 'timeMs'>, out: ParticleAnchor[]): number {
  if (!backDoorView(input.state.session, input.motion).visible) return 0;
  const view: View = { travel: travelDistanceOf(input.state.session), head: input.state.view.live };
  let count = 0;
  input.hall.candles.slots.forEach((slot, index) => {
    if (count >= out.length || candleLight(input.lighting, index, input.sessionMs, input.motion) <= 0) return;
    const at = worldToScreen(placeholderPointOf(slot), view, input.frame);
    if (at === null) return;
    const anchor = out[count] as ParticleAnchor;
    anchor.x = at.x;
    anchor.y = at.y;
    anchor.r = CANDLE_REACH;
    count += 1;
  });
  return count;
}

/** The hit circles of the active targets, which no particle may enter (Req 6.3). */
export function activeCirclesOf(targets: readonly DrawnTarget[]): ActiveCircle[] {
  const circles: ActiveCircle[] = [];
  for (const target of targets) if (target.active && target.centre !== null) circles.push({ centre: target.centre, radius: target.radius });
  return circles;
}

/** A 0xRRGGBB hex token as an rgb() string, made once per colour. */
function rgbOf(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
}

/** Paints one pool: a soft glow and a round core per visible dot, in play-area units scaled to the canvas. */
function paintPool(ctx: CanvasRenderingContext2D, pool: ParticlePool, scale: number, core: string, glow: string): void {
  for (const dot of pool.out) {
    if (!dot.visible) continue;
    const x = dot.x * scale;
    const y = dot.y * scale;
    const r = dot.size * scale;
    ctx.globalAlpha = dot.alpha * GLOW_ALPHA;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * GLOW_SCALE, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = dot.alpha;
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The leaf tones, light enough to read over the dark foliage: grey in the dead world, foliage once revealed. */
const LEAF_GREYS = [theme.grey5, theme.grey6, theme.grey6].map(rgbOf);
const LEAF_COLOURS = [theme.foliage, theme.foliageLit, theme.foliageLit].map(rgbOf);

/** The tone of a leaf: one of three steps, by its `tone` value. */
function toneIndex(tone: number): number {
  return Math.min(2, Math.floor(tone * 3));
}

/** Paints the leaves as turned oval dots: the grey tone, then the foliage tone over it at the reveal's alpha. */
function paintLeaves(ctx: CanvasRenderingContext2D, pool: ParticlePool, scale: number, reveal: number): void {
  for (const leaf of pool.out) {
    if (!leaf.visible) continue;
    const x = leaf.x * scale;
    const y = leaf.y * scale;
    const length = leaf.size * scale;
    const width = length * PARTICLE_TUNING.leafWidthShare;
    const tone = toneIndex(leaf.tone);
    ctx.globalAlpha = leaf.alpha;
    ctx.fillStyle = LEAF_GREYS[tone] as string;
    ctx.beginPath();
    ctx.ellipse(x, y, length, width, leaf.angle, 0, Math.PI * 2);
    ctx.fill();
    if (reveal > 0) {
      ctx.globalAlpha = leaf.alpha * Math.min(1, reveal);
      ctx.fillStyle = LEAF_COLOURS[tone] as string;
      ctx.beginPath();
      ctx.ellipse(x, y, length, width, leaf.angle, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * The particles of one play on `canvas`. The canvas follows its element's size through a ResizeObserver, at the device pixel
 * ratio capped at MAX_PARTICLE_RATIO; `dispose` stops the observer.
 */
export function createGameParticles(canvas: HTMLCanvasElement, random: () => number = Math.random): GameParticles & { dispose(): void } {
  const fireflies = createPool('fireflies', PARTICLE_CAP.fireflies, random);
  const motes = createPool('motes', PARTICLE_CAP.motes, random);
  const leaves = createPool('leaves', PARTICLE_CAP.leaves, random);
  const lanternAnchors = anchorsOf(PARTICLE_CAP.fireflies);
  const candleAnchors = anchorsOf(PARTICLE_CAP.motes);
  const colours = { firefly: rgbOf(theme.lanternGlow), fireflyGlow: rgbOf(theme.lanternWarm), mote: rgbOf(theme.bone), moteGlow: rgbOf(theme.lanternGlow) };
  // An environment without a 2D canvas (jsdom in the unit tests) draws nothing, and is never asked for a context.
  const ctx = typeof CanvasRenderingContext2D === 'undefined' ? null : canvas.getContext('2d');
  let sized = false;
  let cleared = false;
  const observer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          sized = false;
        });
  observer?.observe(canvas);

  const resize = (): void => {
    const ratio = Math.min(globalThis.devicePixelRatio || 1, MAX_PARTICLE_RATIO);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    sized = true;
  };

  return {
    fireflies,
    motes,
    leaves,
    step(input: ParticleFrame): void {
      if (ctx === null) return;
      if (!sized) resize();
      if (input.motion === 'reduced') {
        // No particles in Reduced motion (interaction-invariants.md section 8): cleared once, then left empty.
        if (!cleared) ctx.clearRect(0, 0, canvas.width, canvas.height);
        cleared = true;
        return;
      }
      cleared = false;
      const active = activeCirclesOf(input.targets);
      stepPool(fireflies, lanternAnchors, fireflyAnchors(input.targets, lanternAnchors), PARTICLE_TUNING.firefliesPerLantern, input.timeMs, active);
      stepPool(motes, candleAnchors, moteAnchors(input, candleAnchors), PARTICLE_TUNING.motesPerCandle, input.timeMs, active);
      stepLeaves(leaves, input.leaves === true, input.frame.aspect, input.timeMs, active);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Play-area units are heights, so one unit is the canvas height in pixels.
      const scale = canvas.height;
      paintPool(ctx, fireflies, scale, colours.firefly, colours.fireflyGlow);
      paintPool(ctx, motes, scale, colours.mote, colours.moteGlow);
      paintLeaves(ctx, leaves, scale, input.reveal ?? 0);
    },
    dispose(): void {
      observer?.disconnect();
    },
  };
}
