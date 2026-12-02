// The owner's images on the targets (art-and-theme task 4). The art store is stubbed: a test names the files that "have loaded".
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneTarget } from 'world-view/pixi';
import type { ArtName } from './artRegistry';
import { ECHO_IMAGE, SPIRIT_IMAGE, withTargetArt } from './targetArt';
import { withSpriteArt } from '../stages/whisper-glade/scene';
import { LANTERN_GLOW, LANTERN_IMAGE } from '../stages/lantern-glade/scene';

const loaded = new Set<ArtName>();
vi.mock('./artStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./artStore')>();
  return {
    ...actual,
    artOf: (name: ArtName) => (loaded.has(name) ? { colour: { name }, grey: undefined, width: 512, height: 512, flipX: false } : undefined),
  };
});

const DISC: SceneTarget = { id: 't', point: { x: 1, y: 0.5, depth: 24, anchor: 0 } as SceneTarget['point'], r: 0.1, colour: 0x123456 };

beforeEach(() => loaded.clear());

describe('target art', () => {
  it('a target whose file has not loaded stays the disc it was', () => {
    expect(withTargetArt(DISC, 'echo-orb', ECHO_IMAGE)).toBe(DISC);
    expect(withSpriteArt(DISC, 'spirit-blue')).toBe(DISC);
  });

  it('an echo object with its file carries the orb image, centred, with the same id, point, radius and colour', () => {
    loaded.add('echo-orb');
    const target = withTargetArt(DISC, 'echo-orb', ECHO_IMAGE);
    expect(target.image).toMatchObject({ width: 512, height: 512, size: ECHO_IMAGE.size, pin: ECHO_IMAGE.pin });
    expect({ ...target, image: undefined }).toEqual({ ...DISC, image: undefined });
    expect(target.glow).toBeUndefined();
  });

  it('each spirit carries its own file, centred', () => {
    loaded.add('spirit-blue').add('spirit-gold');
    for (const name of ['spirit-blue', 'spirit-gold'] as const) {
      const target = withSpriteArt(DISC, name);
      expect(target.image?.source).toEqual({ name });
      expect(target.image?.size).toBe(SPIRIT_IMAGE.size);
      expect(target.image?.pin).toEqual(SPIRIT_IMAGE.pin);
    }
  });

  it('a path option is drawn as the lantern it borrows, and only the lit one has the glow', () => {
    loaded.add('lantern-lit').add('lantern-unlit');
    const lit = withSpriteArt(DISC, 'lantern-lit');
    const unlit = withSpriteArt(DISC, 'lantern-unlit');
    expect(lit.image?.pin).toEqual(LANTERN_IMAGE.pin);
    expect(lit.glow).toEqual(LANTERN_GLOW);
    expect(unlit.image?.size).toBe(LANTERN_IMAGE.size);
    expect(unlit.glow).toBeUndefined();
  });
});
