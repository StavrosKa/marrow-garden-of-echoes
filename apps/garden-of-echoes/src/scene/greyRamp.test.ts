// The grey version (art-and-theme Req 3.4; design 3). Property tests over random RGBA bytes.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { GREY_TOKENS, theme } from '../ui/theme';
import { greyPixels, luminance, rampColour, rgbOf, type Rgb } from './greyRamp';

const RAMP: readonly Rgb[] = GREY_TOKENS.map((token) => rgbOf(theme[token]));
const WASH = rgbOf('#142257');

const pixels = fc.uint8Array({ minLength: 4, maxLength: 64 }).map((bytes) => bytes.slice(0, bytes.length - (bytes.length % 4)));

describe('grey version (art-and-theme 3.4)', () => {
  it('alpha is unchanged for any pixels and any wash amount', () => {
    fc.assert(
      fc.property(pixels, fc.double({ min: 0, max: 1, noNaN: true }), (bytes, amount) => {
        const data = new Uint8ClampedArray(bytes);
        greyPixels(data, RAMP, WASH, amount);
        for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(bytes[i]);
      }),
    );
  });

  it('before the wash, the colour lies on the segment between two adjacent ramp steps', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), (r, g, b) => {
        const lum = luminance(r, g, b);
        const colour = rampColour(RAMP, lum);
        const onSome = RAMP.slice(0, -1).some((low, index) => {
          const high = RAMP[index + 1] as Rgb;
          // The same t on every channel, within rounding.
          const ts = [0, 1, 2].map((c) => (high[c] === low[c] ? null : ((colour[c] as number) - (low[c] as number)) / ((high[c] as number) - (low[c] as number))));
          const known = ts.filter((t): t is number => t !== null);
          return known.every((t) => t >= -1e-9 && t <= 1 + 1e-9 && Math.abs(t - (known[0] ?? 0)) < 1e-6);
        });
        expect(onSome).toBe(true);
      }),
    );
  });

  it('a lighter input never gives a darker output', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), (r1, g1, b1, r2, g2, b2) => {
        const data = new Uint8ClampedArray([r1, g1, b1, 255, r2, g2, b2, 255]);
        greyPixels(data, RAMP, WASH, 0.15);
        const out1 = luminance(data[0] ?? 0, data[1] ?? 0, data[2] ?? 0);
        const out2 = luminance(data[4] ?? 0, data[5] ?? 0, data[6] ?? 0);
        const in1 = luminance(r1, g1, b1);
        const in2 = luminance(r2, g2, b2);
        // Rounding to bytes can move the output by about one step either way.
        if (in1 < in2) expect(out1).toBeLessThanOrEqual(out2 + 1);
        if (in2 < in1) expect(out2).toBeLessThanOrEqual(out1 + 1);
      }),
    );
  });

  it('black goes to the darkest step and white to the lightest, before the wash', () => {
    expect(rampColour(RAMP, 0)).toEqual(RAMP[0]);
    expect(rampColour(RAMP, 255)).toEqual(RAMP[RAMP.length - 1]);
  });
});
