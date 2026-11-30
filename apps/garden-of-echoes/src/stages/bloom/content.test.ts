// Contract test for bloom content (garden-level design 4.3, bloom-garden design section 7.4), built on stages/shared/contract.ts.
import { describe, expect, it } from 'vitest';
import { TUNING } from 'marrow/core';
import { parallaxMargin, TUNING as WORLD_TUNING } from 'world-view';
import { loadSegments } from '../../journeys/journeys';
import segmentsJson from '../../journeys/segments.json';
import { registerContract, type ContractMutation } from '../shared/contract';
import shipped from './content.json';
import { CONTROL_ROLES, loadBloom, validateBloom } from './content';

const mutations: ContractMutation[] = [
  { name: 'a missing id', path: 'id', mutate: (json) => void delete json.id },
  { name: 'a wrong version', path: 'version', mutate: (json) => void (json.version = 2) },
  { name: 'the id of another stage', path: 'id', mutate: (json) => void (json.id = 'whisper-hall') },
  { name: 'a non-finite layer depth', path: 'layer.depth', mutate: (json) => void ((json.layer as Record<string, unknown>).depth = Number.NaN) },
  { name: 'no area', path: 'areas', mutate: (json) => void (json.areas = []) },
  { name: 'an area with no width', path: 'areas[0]', mutate: (json) => void ((json.areas as Record<string, unknown>[])[0] = { x: 0.5, y: 0.2, w: 0, h: 0.3 }) },
  { name: 'a non-finite control coordinate', path: 'controls[0].x', mutate: (json) => void ((json.controls as Record<string, unknown>[])[0] = { x: Number.NaN, y: 0.3 }) },
  { name: 'too few control slots', path: 'controls', mutate: (json) => void (json.controls = (json.controls as unknown[]).slice(0, CONTROL_ROLES - 1)) },
  { name: 'a copy key that is not in GARDEN_COPY', path: 'copy.idle', mutate: (json) => void ((json.copy as Record<string, unknown>).idle = 'nothing.here') },
];

registerContract({
  stage: 'bloom',
  validate: validateBloom,
  load: loadBloom,
  shipped,
  mutations,
  copyKeys: (content) => Object.values(content.copy),
});

describe('the Bloom content (bloom-garden design section 7.4)', () => {
  const content = loadBloom(shipped);

  it('its layer is anchored at the garden door arrival, so it is at scale 1 there, and its depth clears the near plane', () => {
    expect(content.layer.anchor).toBe(loadSegments(segmentsJson).doorGarden.to);
    expect(content.layer.depth - content.layer.anchor).toBeGreaterThan(WORLD_TUNING.nearPlane);
  });

  it('1.6: the areas are listed largest first, and there are more control slots than controls (steering 4)', () => {
    const sizes = content.areas.map((area) => area.w * area.h);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    expect(content.controls.length).toBeGreaterThan(CONTROL_ROLES);
  });
});

describe('the Bloom control slots at the largest hit radius (motor help)', () => {
  const content = loadBloom(shipped);
  const m = parallaxMargin(1, 16 / 9);
  const reach = TUNING.hitRadiusMax + m;

  it('1.5: at scale 1, the four controls fit as distinct places with the largest radius, inside the frame', () => {
    const inFrame = content.controls.filter((c) => c.x - reach >= 0 && c.x + reach <= 16 / 9 && c.y - reach >= 0 && c.y + reach <= 1);
    // The greedy pass of placeTargets in authored order: a slot is kept when it is apart from every kept one by more than 2(r + m).
    const kept: { x: number; y: number }[] = [];
    for (const c of inFrame) if (kept.every((k) => Math.hypot(k.x - c.x, k.y - c.y) > 2 * reach)) kept.push(c);
    expect(kept.length).toBeGreaterThanOrEqual(CONTROL_ROLES);
  });
});
