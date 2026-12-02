// Moving images in the Scene Manager, with fake ports (art-and-theme Req 6.1, 6.2; design 5b). No test loads PixiJS.
import { describe, expect, it } from 'vitest';
import { TUNING } from '../core/tuning';
import { createFakePorts, FakeHost, type FakeSprite } from './fakes';
import { imageRect } from './images';
import { createSceneManager } from './sceneManager';
import type { FrameData, ImageMotion, ImageSpec, SceneLayerSpec } from './types';

const HOST_WIDTH = 800;
const HOST_HEIGHT = 400;
const LEAF_GREY = { kind: 'leaf-grey' };
const LEAF = { kind: 'leaf' };
const STILL = { kind: 'still' };

const LEAF_IMAGE: ImageSpec = {
  source: LEAF_GREY,
  width: 300,
  height: 200,
  bounds: { x0: 0, y0: 0, x1: 0.3, y1: 1 },
  fit: 'width',
  anchor: { x: 0.5, y: 0 },
  motion: { group: 'foliage-1', pivot: { x: 0.2, y: 0 } },
};
const STILL_IMAGE: ImageSpec = { source: STILL, width: 100, height: 100, bounds: { x0: 0.4, y0: 0.4, x1: 0.6, y1: 0.6 } };

function layers(images: readonly ImageSpec[]): SceneLayerSpec[] {
  return [
    { id: 'near', depth: TUNING.foregroundDepth * 3, anchor: 0, factor: 0.6, backdrop: false, interaction: false, shapes: [], images },
    { id: 'main', depth: TUNING.foregroundDepth * 2, anchor: 0, factor: TUNING.interactionFactor, backdrop: false, interaction: true, shapes: [] },
  ];
}

function frame(imageMotion: Readonly<Record<string, ImageMotion>> | undefined): FrameData {
  const view = { travel: 0, head: { x: 0, y: 0 } };
  return {
    view,
    interactionView: view,
    interactionHead: view.head,
    decorativeHead: view.head,
    cover: 0,
    accentAlpha: 0.5,
    travelling: false,
    active: new Set(),
    shown: new Set(),
    ...(imageMotion === undefined ? {} : { imageMotion }),
  };
}

async function run(images: readonly ImageSpec[], motion: { current: Readonly<Record<string, ImageMotion>> | undefined }) {
  const fake = createFakePorts(1);
  const host = new FakeHost(HOST_WIDTH, HOST_HEIGHT);
  const manager = createSceneManager(
    {
      host,
      layers: layers(images),
      targets: [],
      sceneScale: 1,
      travelRange: { from: 0, to: 1 },
      coverColour: 0,
      getFrame: () => frame(motion.current),
    },
    fake.ports,
  );
  await manager.start();
  fake.frames.fire(0);
  fake.frames.fire(16);
  return { fake, manager, host };
}

const latest = (sprites: readonly FakeSprite[], source: unknown): FakeSprite => sprites.filter((s) => s.source === source).at(-1) as FakeSprite;

describe('moving images (art-and-theme 3.1)', () => {
  it('the grey and the coloured sprite of a group take its rotation, its pivot and its shift', async () => {
    const motion = { current: { 'foliage-1': { rotation: 0.05, shift: 0.02 } } as Readonly<Record<string, ImageMotion>> | undefined };
    const { fake } = await run([LEAF_IMAGE, { ...LEAF_IMAGE, source: LEAF, accent: true }], motion);
    const rect = imageRect(LEAF_IMAGE, HOST_WIDTH / HOST_HEIGHT);
    for (const source of [LEAF_GREY, LEAF]) {
      const sprite = latest(fake.sprites, source);
      expect(sprite.rotation).toBe(0.05);
      expect(sprite.pivotX).toBe(0.2);
      expect(sprite.pivotY).toBe(0);
      expect(sprite.x).toBeCloseTo(rect.x0 + 0.02, 9);
      expect(sprite.y).toBeCloseTo(rect.y0, 9);
      expect(sprite.width).toBeCloseTo(rect.x1 - rect.x0, 9);
    }
    // The next frame's value replaces the last one: the shift does not add up.
    motion.current = { 'foliage-1': { rotation: -0.03, shift: -0.01 } };
    fake.frames.fire(32);
    const sprite = latest(fake.sprites, LEAF);
    expect(sprite.rotation).toBe(-0.03);
    expect(sprite.x).toBeCloseTo(rect.x0 - 0.01, 9);
  });

  it('a group the frame does not name, and a frame without motion, leave the sprite at rest', async () => {
    const motion = { current: { other: { rotation: 0.2, shift: 0.1 } } as Readonly<Record<string, ImageMotion>> | undefined };
    const { fake } = await run([LEAF_IMAGE], motion);
    const rect = imageRect(LEAF_IMAGE, HOST_WIDTH / HOST_HEIGHT);
    expect(latest(fake.sprites, LEAF_GREY).rotation).toBe(0);
    expect(latest(fake.sprites, LEAF_GREY).x).toBeCloseTo(rect.x0, 9);
    motion.current = undefined;
    fake.frames.fire(32);
    expect(latest(fake.sprites, LEAF_GREY).rotation).toBe(0);
  });

  it('an image without motion is laid out as before and never turns', async () => {
    const motion = { current: { 'foliage-1': { rotation: 0.3, shift: 0.1 } } as Readonly<Record<string, ImageMotion>> | undefined };
    const { fake } = await run([STILL_IMAGE, LEAF_IMAGE], motion);
    const still = latest(fake.sprites, STILL);
    const rect = imageRect(STILL_IMAGE, HOST_WIDTH / HOST_HEIGHT);
    expect(still.rotation).toBe(0);
    expect(still.pivotX).toBe(0);
    expect(still.pivotY).toBe(0);
    expect(still.x).toBeCloseTo(rect.x0, 9);
  });

  it('a redraw for a new aspect lays the moving sprite out again and keeps its motion', async () => {
    const motion = { current: { 'foliage-1': { rotation: 0.05, shift: 0.02 } } as Readonly<Record<string, ImageMotion>> | undefined };
    const { fake, host } = await run([LEAF_IMAGE], motion);
    const before = fake.sprites.length;
    host.clientWidth = HOST_HEIGHT;
    fake.observers.callback?.();
    fake.frames.fire(32);
    expect(fake.sprites.length).toBeGreaterThan(before);
    const sprite = latest(fake.sprites, LEAF_GREY);
    const rect = imageRect(LEAF_IMAGE, 1);
    expect(sprite.rotation).toBe(0.05);
    expect(sprite.x).toBeCloseTo(rect.x0 + 0.02, 9);
  });
});
