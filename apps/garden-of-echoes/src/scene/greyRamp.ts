// The grey version of an art file (art-and-theme Req 3.4; design 3; art-and-motion.md, "Uncoloured versions"). Pure: it
// rewrites the RGB of RGBA bytes in place. Each pixel's luminance (of its sRGB values) is placed on the grey ramp,
// darkest to lightest, by linear interpolation between adjacent steps, then mixed towards the wash colour. Alpha is
// never touched.

/** An RGB triple, 0 to 255 per channel. */
export type Rgb = readonly [number, number, number];

/** The luminance weights of sRGB (Rec. 709), applied to the 8-bit values. */
const WEIGHTS: Rgb = [0.2126, 0.7152, 0.0722];
const MAX = 255;

/** A hex colour such as #0A0C14 as an RGB triple. */
export function rgbOf(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** The luminance of a pixel, 0 to 255. */
export function luminance(r: number, g: number, b: number): number {
  return WEIGHTS[0] * r + WEIGHTS[1] * g + WEIGHTS[2] * b;
}

/** The colour on the ramp for a luminance, before the wash: linear between the two adjacent steps. */
export function rampColour(ramp: readonly Rgb[], lum: number): Rgb {
  const last = ramp.length - 1;
  const position = (Math.min(MAX, Math.max(0, lum)) / MAX) * last;
  const index = Math.min(last - 1, Math.floor(position));
  const t = position - index;
  const low = ramp[index] ?? [0, 0, 0];
  const high = ramp[index + 1] ?? low;
  return [low[0] + (high[0] - low[0]) * t, low[1] + (high[1] - low[1]) * t, low[2] + (high[2] - low[2]) * t];
}

/** Rewrites the RGB of every pixel of `rgba` to its grey version: the ramp colour mixed with `wash` by `amount` (0 to 1). */
export function greyPixels(rgba: Uint8ClampedArray, ramp: readonly Rgb[], wash: Rgb, amount: number): void {
  if (ramp.length < 2) throw new Error('greyPixels: the ramp needs at least two steps');
  const keep = 1 - amount;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const [r, g, b] = rampColour(ramp, luminance(rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0));
    rgba[i] = r * keep + wash[0] * amount;
    rgba[i + 1] = g * keep + wash[1] * amount;
    rgba[i + 2] = b * keep + wash[2] * amount;
  }
}
