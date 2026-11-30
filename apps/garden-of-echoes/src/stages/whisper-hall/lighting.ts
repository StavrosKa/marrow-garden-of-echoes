// The light of the hall over time (hall-level design 2.6; requirements 8.2 to 8.5). The rules say how many candles are lit and
// how warm the room is; this file says how bright each one is at a time. Each candle that is lit starts a rise of
// HALL_TUNING.candleEaseMs, and the warmth moves from where it was to the new step over HALL_TUNING.warmthEaseMs. Both are eased
// (never a jump of less than the steering minimum), and both only rise, because the rules only add. The flicker of a lit candle
// is the one of the lanterns: at most 15% either way, in cycles of 1.5 s or longer, and steady in Reduced motion.
// Pure: the times are session times that the caller reads from its session clock.
import type { MotionLevel } from 'marrow/core';
import { flickerFactor } from '../../scene/flicker';
import { HALL_TUNING } from './tuning';

export interface HallLighting {
  /** The session time at which each candle was lit, or null while it is unlit. */
  readonly candleLitAt: readonly (number | null)[];
  readonly warmthFrom: number;
  readonly warmthTo: number;
  /** The session time at which the warmth began its last move. */
  readonly warmthAt: number;
}

/** A hall with every candle unlit and the room cold. */
export function createLighting(candles: number): HallLighting {
  return { candleLitAt: Array.from({ length: candles }, () => null), warmthFrom: 0, warmthTo: 0, warmthAt: 0 };
}

function clampUnit(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/** The share of an ease that has run at `nowMs`, for an ease that began at `atMs` and lasts `durationMs`. */
function eased(nowMs: number, atMs: number, durationMs: number): number {
  return clampUnit((nowMs - atMs) / durationMs);
}

/** The warmth now, 0 to 1: a straight move from the old step to the new one over HALL_TUNING.warmthEaseMs. */
export function warmthLevel(lighting: HallLighting, nowMs: number): number {
  const share = eased(nowMs, lighting.warmthAt, HALL_TUNING.warmthEaseMs);
  return lighting.warmthFrom + (lighting.warmthTo - lighting.warmthFrom) * share;
}

/** The brightness of candle `index` now, 0 (unlit) to 1 (lit and risen), before the flicker. */
export function candleLevel(lighting: HallLighting, index: number, nowMs: number): number {
  const litAt = lighting.candleLitAt[index];
  return litAt === null || litAt === undefined ? 0 : eased(nowMs, litAt, HALL_TUNING.candleEaseMs);
}

/** The brightness of candle `index` with the flicker of the room's time: the level times the factor (Req 8.3, 8.4). */
export function candleLight(lighting: HallLighting, index: number, nowMs: number, motion: MotionLevel): number {
  const level = candleLevel(lighting, index, nowMs);
  return level === 0 ? 0 : level * flickerFactor(motion, nowMs);
}

/**
 * The lighting after the candles `total - count` to `total - 1` were lit at `nowMs` (the `candlesLit` effect). A candle that was
 * lit before keeps its time, so lighting more candles never dims one.
 */
export function withCandlesLit(lighting: HallLighting, count: number, total: number, nowMs: number): HallLighting {
  const candleLitAt = lighting.candleLitAt.map((litAt, index) => (litAt === null && index >= total - count && index < total ? nowMs : litAt));
  return { ...lighting, candleLitAt };
}

/**
 * The lighting after the room warmed to `warmth` at `nowMs` (the `roomWarmed` effect). The move starts from the warmth the room
 * has now, so a new step never jumps, and a value below the current target is ignored: the room never cools (Req 8.5).
 */
export function withRoomWarmed(lighting: HallLighting, warmth: number, nowMs: number): HallLighting {
  if (warmth <= lighting.warmthTo) return lighting;
  return { ...lighting, warmthFrom: warmthLevel(lighting, nowMs), warmthTo: warmth, warmthAt: nowMs };
}
