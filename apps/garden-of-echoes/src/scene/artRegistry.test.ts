// The art registry and the slot fallback (art-and-theme Req 3.1, 3.2, 3.4).
import { describe, expect, it } from 'vitest';
import { ART_NAMES, artEntry, artUrl, DELIVERED, hasGrey } from './artRegistry';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artOf, GREY_WASH_HEX } from './artStore';
import { SPRITE_NAMES, spriteSlot } from './spriteSlot';

describe('art registry (art-and-theme 3)', () => {
  it('3.1: every name has an entry, and a delivered file is its own file', () => {
    for (const name of ART_NAMES) {
      const entry = artEntry(name);
      expect(['file', 'reuse', 'none']).toContain(entry.kind);
      if (DELIVERED.has(name)) expect(entry.kind).toBe('file');
    }
  });

  it('3.1: the agreed reuse is a mirror of a delivered file, and each trunk keeps its own edge', () => {
    expect(artEntry('fog-2')).toEqual({ kind: 'reuse', of: 'fog-1', flipX: true });
    expect(artEntry('grass-2')).toEqual({ kind: 'reuse', of: 'grass-1', flipX: true });
    expect(artEntry('foliage-2')).toEqual({ kind: 'reuse', of: 'foliage-1', flipX: true });
    expect(artEntry('glade2-trunk-left')).toEqual({ kind: 'reuse', of: 'glade1-trunk-right', flipX: true });
    expect(artEntry('glade2-trunk-right')).toEqual({ kind: 'reuse', of: 'glade1-trunk-left', flipX: true });
  });

  it('3.1: a name with neither a file nor a reuse draws nothing of its own', () => {
    expect(artEntry('hall-wall')).toEqual({ kind: 'none' });
    expect(artEntry('glade2-ground')).toEqual({ kind: 'none' });
  });

  it('3.4: targets, candles and Bloom have no grey version; forest pieces do', () => {
    for (const name of ['lantern-unlit', 'lantern-lit', 'spirit-blue', 'spirit-gold', 'echo-orb', 'echo-swirl', 'candle-unlit', 'candle-lit', 'bloom-backdrop', 'bloom-ground'] as const) {
      expect(hasGrey(name), name).toBe(false);
    }
    for (const name of ['forest-sky', 'glade1-ground', 'fog-1', 'hall-wall'] as const) expect(hasGrey(name), name).toBe(true);
  });

  it('2.4: URLs are built under the base path', () => {
    expect(artUrl('/garden/', 'forest-sky')).toBe('/garden/art/forest-sky.webp');
    expect(artUrl('/garden', 'forest-sky')).toBe('/garden/art/forest-sky.webp');
    expect(artUrl('/', 'fog-1')).toBe('/art/fog-1.webp');
  });

  it('3.2: before any file has loaded, every slot is its placeholder and has no image', () => {
    for (const name of ART_NAMES) expect(artOf(name)).toBeUndefined();
    for (const name of SPRITE_NAMES) {
      const slot = spriteSlot(name);
      expect(slot.image).toBeUndefined();
      expect(slot.drawable.length).toBeGreaterThan(0);
    }
  });
});

describe('grey wash colour (art-and-theme 3.4)', () => {
  it('is night2 of art-and-motion.md', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
    const steering = readFileSync(path.join(root, '.kiro', 'steering', 'art-and-motion.md'), 'utf8');
    expect(steering).toContain(`\`night2\` \`${GREY_WASH_HEX}\``);
  });
});
