// The ambient motion of the scenes (art-and-theme Req 6.1, 6.2, 6.4, 6.5; design 5b).
import { TUNING } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { imageRect } from 'world-view/pixi';
import lanternContent from '../stages/lantern-glade/content.json';
import hallContent from '../stages/whisper-hall/content.json';
import { AMBIENT_BUDGET, AMBIENT_GROUPS, AMBIENT_SCALE, ambientValue, createAmbient, stepAmbient, type AmbientClass } from './ambient';
import { artEntry, type ArtName } from './artRegistry';
import { bandsOf, type Backdrop, type LayerBand } from './sceneSetup';

const ASPECT = 16 / 9;
const BACKDROPS = ['lantern', 'whisper', 'hall', 'bloom'] as const satisfies readonly Backdrop[];

/** The delivered pixel sizes of the moving files (docs/licenses.md, "Art"). */
const SIZE: Partial<Record<ArtName, { width: number; height: number }>> = {
  'foliage-1': { width: 1200, height: 448 },
  'foliage-2': { width: 1200, height: 448 },
  'grass-1': { width: 800, height: 329 },
  'grass-2': { width: 800, height: 280 },
  'fog-1': { width: 1600, height: 541 },
  'fog-2': { width: 1600, height: 440 },
  'hall-drape-left': { width: 573, height: 2160 },
};

function sizeOf(name: ArtName): { width: number; height: number } {
  const entry = artEntry(name);
  const source = entry.kind === 'reuse' && SIZE[name] === undefined ? entry.of : name;
  const size = SIZE[source];
  if (size === undefined) throw new Error(`no size for ${source}`);
  return size;
}

function movingBands(backdrop: Backdrop): Array<{ layer: string; band: LayerBand }> {
  return Object.entries(bandsOf(backdrop)).flatMap(([layer, bands]) =>
    bands.filter((band) => band.motion !== undefined).map((band) => ({ layer, band })),
  );
}

const groupOf = (id: string) => AMBIENT_GROUPS.find((group) => group.id === id);

/** The four corners of a band's drawn box after a turn about its pivot by `angle` and a shift. */
function cornersAt(band: LayerBand, angle: number, shift: number): Array<{ x: number; y: number }> {
  const rect = imageRect({ source: null, ...sizeOf(band.name), ...band.art }, ASPECT);
  const pivot = band.motion?.pivot ?? { x: 0, y: 0 };
  const px = rect.x0 + pivot.x * (rect.x1 - rect.x0);
  const py = rect.y0 + pivot.y * (rect.y1 - rect.y0);
  return [
    [rect.x0, rect.y0],
    [rect.x1, rect.y0],
    [rect.x0, rect.y1],
    [rect.x1, rect.y1],
  ].map(([x = 0, y = 0]) => ({
    x: px + (x - px) * Math.cos(angle) - (y - py) * Math.sin(angle) + shift,
    y: py + (x - px) * Math.sin(angle) + (y - py) * Math.cos(angle),
  }));
}

describe('ambient motion (art-and-theme 3.2)', () => {
  it('6.1 6.2: each scene stays inside the motion budget, and every moving band names a group that exists', () => {
    for (const backdrop of BACKDROPS) {
      const counts: Record<AmbientClass, Set<string>> = { leaves: new Set(), grass: new Set(), fog: new Set(), drapes: new Set() };
      for (const { band } of movingBands(backdrop)) {
        const group = groupOf(band.motion?.group ?? '');
        expect(group, `${band.name} names ${band.motion?.group}`).toBeDefined();
        if (group !== undefined) counts[group.cls].add(group.id);
      }
      for (const cls of Object.keys(counts) as AmbientClass[]) expect(counts[cls].size).toBeLessThanOrEqual(AMBIENT_BUDGET[cls]);
    }
    expect(movingBands('lantern').map(({ band }) => band.name).sort()).toEqual(['fog-1', 'fog-2', 'foliage-1', 'foliage-2', 'grass-1', 'grass-2']);
    expect(movingBands('hall').map(({ band }) => band.name).sort()).toEqual(['hall-drape-left', 'hall-drape-right']);
  });

  it('6.1: foliage and grass turn, fog drifts, and the fog stays behind the interaction layer', () => {
    for (const { layer, band } of movingBands('lantern')) {
      const group = groupOf(band.motion?.group ?? '');
      if (band.name.startsWith('fog')) {
        expect(group?.kind).toBe('drift');
        expect(layer).toBe('layer-2');
      } else {
        expect(group?.kind).toBe('turn');
      }
    }
  });

  it('6.1 6.2: no moving foreground piece reaches a slot at its largest swing, at the largest hit radius', () => {
    const forestSlots = lanternContent.slots.map((slot) => ({ x: slot.x, y: slot.y, r: TUNING.hitRadiusMax }));
    const hallSlots = [...hallContent.echoes.slots, ...hallContent.candles.slots].map((slot) => ({ x: slot.x, y: slot.y, r: TUNING.hitRadiusMax }));
    const cases: Array<[Backdrop, typeof forestSlots]> = [
      ['lantern', forestSlots],
      ['whisper', forestSlots],
      ['hall', hallSlots],
    ];
    for (const [backdrop, slots] of cases) {
      for (const { layer, band } of movingBands(backdrop)) {
        if (layer !== 'layer-4') continue;
        const group = groupOf(band.motion?.group ?? '');
        if (group === undefined) throw new Error(`no group for ${band.name}`);
        const swing = group.amplitude * AMBIENT_SCALE.full.amplitude;
        for (const angle of [swing, -swing]) {
          const corners = cornersAt(band, group.kind === 'turn' ? angle : 0, group.kind === 'drift' ? angle : 0);
          const box = {
            x0: Math.min(...corners.map((c) => c.x)),
            x1: Math.max(...corners.map((c) => c.x)),
            y0: Math.min(...corners.map((c) => c.y)),
            y1: Math.max(...corners.map((c) => c.y)),
          };
          for (const slot of slots) {
            const clear = box.x1 <= slot.x - slot.r || box.x0 >= slot.x + slot.r || box.y1 <= slot.y - slot.r || box.y0 >= slot.y + slot.r;
            expect(clear, `${backdrop} ${band.name} at ${angle} against (${slot.x}, ${slot.y})`).toBe(true);
          }
        }
      }
    }
  });

  it('6.4: a session delta of 0 (Pause, a hidden tab, the hold) moves nothing', () => {
    const ambient = createAmbient();
    stepAmbient(ambient, 1234, 'full');
    const before = JSON.stringify(ambient.groups);
    const time = ambient.timeMs;
    for (let i = 0; i < 10; i += 1) stepAmbient(ambient, 0, 'full');
    expect(ambient.timeMs).toBe(time);
    expect(JSON.stringify(ambient.groups)).toBe(before);
  });

  it('6.5: Gentle halves amplitude and speed; Reduced keeps a quarter of the amplitude', () => {
    expect(AMBIENT_SCALE).toEqual({ full: { amplitude: 1, speed: 1 }, gentle: { amplitude: 0.5, speed: 0.5 }, reduced: { amplitude: 0.25, speed: 0.5 } });
    for (const group of AMBIENT_GROUPS) {
      for (const t of [0, 900, 3100, 17000]) {
        expect(ambientValue(group, t, 'gentle')).toBeCloseTo(ambientValue(group, t, 'full') * 0.5, 12);
        expect(ambientValue(group, t, 'reduced')).toBeCloseTo(ambientValue(group, t, 'full') * 0.25, 12);
      }
    }
    const full = createAmbient();
    const gentle = createAmbient();
    stepAmbient(full, 1000, 'full');
    stepAmbient(gentle, 2000, 'gentle');
    expect(gentle.timeMs).toBe(full.timeMs);
  });

  it('6.5: a change of level takes effect in the next step without a jump of phase', () => {
    const ambient = createAmbient();
    stepAmbient(ambient, 5000, 'full');
    const time = ambient.timeMs;
    stepAmbient(ambient, 0, 'reduced');
    expect(ambient.timeMs).toBe(time);
    for (const group of AMBIENT_GROUPS) {
      const value = ambient.groups[group.id];
      const expected = ambientValue(group, time, 'reduced');
      expect(group.kind === 'turn' ? value?.rotation : value?.shift).toBeCloseTo(expected, 12);
    }
  });

  it('6.1: each group moves on its own phase, and the values stay within their amplitude', () => {
    const ambient = createAmbient();
    const seen = new Set<string>();
    for (let step = 0; step < 400; step += 1) {
      stepAmbient(ambient, 250, 'full');
      for (const group of AMBIENT_GROUPS) {
        const value = ambient.groups[group.id];
        const magnitude = Math.abs(group.kind === 'turn' ? (value?.rotation ?? 0) : (value?.shift ?? 0));
        expect(magnitude).toBeLessThanOrEqual(group.amplitude + 1e-12);
      }
    }
    for (const group of AMBIENT_GROUPS) seen.add(`${group.periodMs}:${group.phase}`);
    expect(seen.size).toBe(AMBIENT_GROUPS.length);
  });
});
