// The foreground art of both glades stays out of the lantern and spirit slots (art-and-theme Req 4.2; design 4.1).
import { TUNING } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { imageRect } from 'world-view/pixi';
import lanternContent from '../stages/lantern-glade/content.json';
import whisperContent from '../stages/whisper-glade/content.json';
import { artEntry, type ArtName } from './artRegistry';
import { NO_FILL } from './forestLayers';
import { bandsOf, sceneLayersOf, type Backdrop } from './sceneSetup';
import { colourNumber, theme as themeTokens } from '../ui/theme';

/** The play area is 16:9 (GardenStage ASPECT). */
const ASPECT = 16 / 9;

/** The delivered pixel size of each file the foreground draws (docs/licenses.md, "Art"). */
const SIZE: Partial<Record<ArtName, { width: number; height: number }>> = {
  'glade1-trunk-left': { width: 808, height: 2160 },
  'glade1-trunk-right': { width: 989, height: 2160 },
  'foliage-1': { width: 1200, height: 448 },
  'grass-1': { width: 800, height: 329 },
  'glade2-trunk-left': { width: 739, height: 2160 },
  'glade2-trunk-right': { width: 1066, height: 2160 },
  'foliage-2': { width: 1200, height: 448 },
  'foliage-3': { width: 1200, height: 640 },
  'grass-2': { width: 800, height: 280 },
  'stones-1': { width: 600, height: 357 },
  'stones-2': { width: 600, height: 357 },
  'mushrooms-1': { width: 553, height: 400 },
  'mushrooms-2': { width: 553, height: 400 },
};

/** The size of a band's file, through the registry's reuse. */
function sizeOf(name: ArtName): { width: number; height: number } {
  const entry = artEntry(name);
  const source = entry.kind === 'reuse' ? entry.of : name;
  const size = SIZE[source];
  if (size === undefined) throw new Error(`no size for ${source}`);
  return size;
}

/** The lantern slots, as discs of the largest hit radius help can give. */
const SLOTS = lanternContent.slots.map((slot) => ({ x: slot.x, y: slot.y, r: TUNING.hitRadiusMax }));

describe('foreground bands (art-and-theme 4.2)', () => {
  for (const backdrop of ['lantern', 'whisper'] as const satisfies readonly Backdrop[]) {
    it(`no foreground file of the ${backdrop} glade overlaps a lantern slot at the largest hit radius`, () => {
      const foreground = bandsOf(backdrop)['layer-4'] ?? [];
      expect(foreground.length).toBeGreaterThan(0);
      for (const band of foreground) {
        const rect = imageRect({ source: null, ...sizeOf(band.name), ...band.art }, ASPECT);
        for (const slot of SLOTS) {
          const clear = rect.x1 <= slot.x - slot.r || rect.x0 >= slot.x + slot.r || rect.y1 <= slot.y - slot.r || rect.y0 >= slot.y + slot.r;
          expect(clear, `${band.name} ${JSON.stringify(rect)} against the slot at ${slot.x}`).toBe(true);
        }
      }
    });
  }

  it('the journey props on the ground (task 4) stay out of the lantern, spirit and path slots of both glades', () => {
    const slots = [
      ...SLOTS,
      ...[...whisperContent.spiritSlots, whisperContent.pathSlots.fireflies, whisperContent.pathSlots.candles].map((slot) => ({ x: slot.x, y: slot.y, r: TUNING.hitRadiusMax })),
    ];
    const props = ['stones-1', 'stones-2', 'mushrooms-1', 'mushrooms-2'];
    for (const backdrop of ['lantern', 'whisper'] as const) {
      const ground = (bandsOf(backdrop)['layer-3'] ?? []).filter((band) => props.includes(band.name));
      expect(ground).toHaveLength(2);
      for (const band of ground) {
        const rect = imageRect({ source: null, ...sizeOf(band.name), ...band.art }, ASPECT);
        for (const slot of slots) {
          const clear = rect.x1 <= slot.x - slot.r || rect.x0 >= slot.x + slot.r || rect.y1 <= slot.y - slot.r || rect.y0 >= slot.y + slot.r;
          expect(clear, `${band.name} ${JSON.stringify(rect)} against the slot at (${slot.x}, ${slot.y})`).toBe(true);
        }
      }
    }
  });

  it('the hall stands among the far trees of the Whisper Glade only, behind the interaction layer', () => {
    const names = (backdrop: Backdrop, layerId: string) => (bandsOf(backdrop)[layerId] ?? []).map((band) => band.name);
    expect(names('whisper', 'layer-2')).toContain('hall-exterior');
    for (const layerId of ['layer-0', 'layer-1', 'layer-2', 'layer-3', 'layer-4']) expect(names('lantern', layerId)).not.toContain('hall-exterior');
  });

  it('fog sits behind the interaction layer', () => {
    for (const backdrop of ['lantern', 'whisper'] as const) {
      const names = (layerId: string) => (bandsOf(backdrop)[layerId] ?? []).map((band) => band.name);
      expect(names('layer-2')).toEqual(expect.arrayContaining(['fog-1', 'fog-2']));
      expect([...names('layer-3'), ...names('layer-4')]).not.toContain('fog-1');
    }
  });
});

describe('the forest sky (fixed 2026-12-02)', () => {
  for (const backdrop of ['lantern', 'whisper'] as const satisfies readonly Backdrop[]) {
    it(`the hills layer of the ${backdrop} glade paints no fill over the sky, and the sky is the farthest layer`, () => {
      const [far, hills] = sceneLayersOf(backdrop);
      expect(far?.id).toBe('layer-0');
      expect(far?.fill).toBe(colourNumber('night'));
      expect(hills?.id).toBe('layer-1');
      expect(hills?.fill).toBeUndefined();
      expect(Object.hasOwn(themeTokens, NO_FILL)).toBe(false);
      expect((bandsOf(backdrop)['layer-0'] ?? []).map((band) => band.name)).toEqual(['forest-sky']);
    });
  }
});
