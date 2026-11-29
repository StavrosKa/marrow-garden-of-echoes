// Images in the Scene Manager, with fake ports (art-and-theme Req 1.1-1.6; design 1.3, 1.4). No test loads PixiJS.
import { TUNING as MARROW_TUNING } from 'marrow/core';
import { describe, expect, it } from 'vitest';
import { TUNING } from '../core/tuning';
import type { WorldPoint } from '../core/types';
import { createFakePorts, FakeContainer, FakeGraphics, FakeHost, FakeSprite } from './fakes';
import { imageRect } from './images';
import { createSceneManager } from './sceneManager';
import type { FrameData, ImageSpec, SceneLayerSpec, SceneTarget } from './types';

const HOST_WIDTH = 800;
const HOST_HEIGHT = 400;
const ASPECT = HOST_WIDTH / HOST_HEIGHT;
const SKY = { kind: 'sky' };
const SKY_COLOUR = { kind: 'sky-colour' };
const LAMP = { kind: 'lamp' };

function layers(images: readonly ImageSpec[]): SceneLayerSpec[] {
  return [
    { id: 'back', depth: TUNING.horizonDepth, anchor: 0, factor: 0, backdrop: true, interaction: false, fill: 1, shapes: [], images },
    { id: 'main', depth: TUNING.foregroundDepth * 2, anchor: 0, factor: TUNING.interactionFactor, backdrop: false, interaction: true, shapes: [] },
  ];
}

function target(extra: Partial<SceneTarget> = {}): SceneTarget {
  const point: WorldPoint = { depth: TUNING.foregroundDepth * 2, anchor: 0, factor: TUNING.interactionFactor, x: 0.5, y: 0.5 };
  return { id: 't', point, r: MARROW_TUNING.hitRadius, colour: 0xf0a840, ...extra };
}

function frame(accentAlpha: number): FrameData {
  const view = { travel: 0, head: { x: 0, y: 0 } };
  return {
    view,
    interactionView: view,
    interactionHead: view.head,
    decorativeHead: view.head,
    cover: 0,
    accentAlpha,
    travelling: false,
    active: new Set(['t']),
    shown: new Set(['t']),
  };
}

async function run(images: readonly ImageSpec[], targets: readonly SceneTarget[], accentAlpha = 0.25) {
  const fake = createFakePorts(1);
  const manager = createSceneManager(
    {
      host: new FakeHost(HOST_WIDTH, HOST_HEIGHT),
      layers: layers(images),
      targets,
      sceneScale: 1,
      travelRange: { from: 0, to: 1 },
      coverColour: 0,
      getFrame: () => frame(accentAlpha),
    },
    fake.ports,
  );
  await manager.start();
  fake.frames.fire(0);
  fake.frames.fire(16);
  const stage = fake.applications[0]?.stage;
  return { fake, manager, stage };
}

const SKY_IMAGE: ImageSpec = { source: SKY, width: 400, height: 100, bounds: { x0: 0, y0: 0, x1: 1, y1: 1 }, fit: 'width', anchor: { x: 0.5, y: 1 } };

describe('scene images (art-and-theme 1.1)', () => {
  it('a layer with images creates one sprite per image, with the laid-out box and the flip', async () => {
    const { fake } = await run([SKY_IMAGE, { ...SKY_IMAGE, source: SKY_COLOUR, flipX: true, accent: true }], []);
    const sky = fake.sprites.filter((sprite) => sprite.source === SKY);
    const colour = fake.sprites.filter((sprite) => sprite.source === SKY_COLOUR);
    expect(sky.length).toBeGreaterThan(0);
    const latest = sky[sky.length - 1] as FakeSprite;
    const rect = imageRect(SKY_IMAGE, ASPECT);
    expect(latest.x).toBeCloseTo(rect.x0, 9);
    expect(latest.y).toBeCloseTo(rect.y0, 9);
    expect(latest.width).toBeCloseTo(rect.x1 - rect.x0, 9);
    expect(latest.height).toBeCloseTo(rect.y1 - rect.y0, 9);
    expect(latest.flipX).toBe(false);
    expect(colour[colour.length - 1]?.flipX).toBe(true);
  });

  it('accent images sit in a container that takes accentAlpha; base images do not', async () => {
    const { stage } = await run([SKY_IMAGE, { ...SKY_IMAGE, source: SKY_COLOUR, accent: true }], [], 0.4);
    const world = stage?.children[0] as FakeContainer;
    const back = world.children[0] as FakeContainer;
    // base Graphics, base images, accent Graphics, accent images
    expect(back.children.map((child) => child.constructor.name)).toEqual(['FakeGraphics', 'FakeContainer', 'FakeGraphics', 'FakeContainer']);
    const baseImages = back.children[1] as FakeContainer;
    const accentImages = back.children[3] as FakeContainer;
    expect((baseImages.children[0] as FakeSprite).source).toBe(SKY);
    expect((accentImages.children[0] as FakeSprite).source).toBe(SKY_COLOUR);
    expect(accentImages.alpha).toBe(0.4);
    expect(baseImages.alpha).toBe(1);
  });

  it('a layer with shapes only has no image containers, as before', async () => {
    const { stage } = await run([], []);
    const world = stage?.children[0] as FakeContainer;
    const back = world.children[0] as FakeContainer;
    expect(back.children.map((child) => child.constructor.name)).toEqual(['FakeGraphics', 'FakeGraphics']);
  });

  it('a target with an image draws the sprite pinned at its position and scaled with depth, and no disc', async () => {
    const image = { source: LAMP, width: 512, height: 256, size: 2, pin: { x: 0.5, y: 0.25 } };
    const { fake, manager } = await run([], [target({ image })]);
    const sprite = fake.sprites.find((s) => s.source === LAMP) as FakeSprite;
    const [entry] = manager.debugTargets();
    const scale = entry?.scale ?? Number.NaN;
    const width = image.size * MARROW_TUNING.hitRadius * scale;
    expect(sprite.width).toBeCloseTo(width, 9);
    expect(sprite.height).toBeCloseTo(width / 2, 9);
    expect(sprite.x).toBeCloseTo(-0.5 * width, 9);
    expect(sprite.y).toBeCloseTo(-0.25 * (width / 2), 9);
    const disc = fake.graphics.find((g) => g.calls.some((c) => c.op === 'circle'));
    expect(disc, 'no disc is drawn for an image target without a glow').toBeUndefined();
  });

  it('a glow is drawn in rings at its alpha, and setTargetColour redraws it in the new colour', async () => {
    const image = { source: LAMP, width: 512, height: 512, size: 2, pin: { x: 0.5, y: 0.5 } };
    const { fake, manager } = await run([], [target({ image, glow: { radius: 1.2, rings: 3, alpha: 0.2 } })]);
    const glow = fake.graphics.find((g) => g.calls.some((c) => c.op === 'circle')) as FakeGraphics;
    const fills = glow.calls.filter((c) => c.op === 'fill');
    expect(fills).toEqual([
      { op: 'fill', args: [0xf0a840, 0.2] },
      { op: 'fill', args: [0xf0a840, 0.2] },
      { op: 'fill', args: [0xf0a840, 0.2] },
    ]);
    manager.setTargetColour('t', 0x123456);
    expect(glow.calls.filter((c) => c.op === 'fill').every((c) => c.args[0] === 0x123456)).toBe(true);
  });
});
