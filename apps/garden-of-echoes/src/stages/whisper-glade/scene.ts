// The Whisper Glade scene data (garden-level design 2.8, 2.9; requirements 5.6, 8.1, 22.2 to 22.4). The spirits and the
// path options are the targets of the Scene Manager, each at its placed point. A spirit's sprite follows its shape (a blue
// drop, a gold leaf), so the colour and the shape of the sprite agree (Req 5.6). The stage's logic does not read the sprite.
import type { SceneTarget } from 'world-view/pixi';
import type { GardenState, WhisperShape } from '../../session/stageDriver';
import { spriteSlot, type SpriteName } from '../../scene/spriteSlot';
import { SPIRIT_IMAGE, withTargetArt } from '../../scene/targetArt';
import { LANTERN_GLOW, LANTERN_IMAGE } from '../lantern-glade/scene';

/** The sprite of a whisper target. The blue drop is spirit-blue, the gold leaf spirit-gold; the path options use the lantern sprites. */
export function spriteOfShape(shape: WhisperShape): SpriteName {
  switch (shape) {
    case 'drop':
      return 'spirit-blue';
    case 'leaf':
      return 'spirit-gold';
    case 'fireflies':
      return 'lantern-lit';
    case 'candles':
      return 'lantern-unlit';
  }
}

/** Whether a marker shape is a whisper target whose image has loaded, so the scene draws it with its symbol. */
export function hasWhisperArt(shape: string): boolean {
  if (shape !== 'drop' && shape !== 'leaf' && shape !== 'fireflies' && shape !== 'candles') return false;
  return spriteSlot(spriteOfShape(shape)).image !== undefined;
}

/** The colour of a sprite slot's placeholder. */
function colourOf(name: SpriteName): number {
  return spriteSlot(name).drawable[0]?.colour ?? 0;
}

/**
 * The Whisper Glade targets for the Scene Manager: each target that the placement holds, with the hit radius of the round.
 * The Scene Manager draws only the targets that are shown, so the list holds every placed target.
 */
export function whisperSceneTargets(state: GardenState): SceneTarget[] {
  const stage = state.stage;
  const placed = state.placed;
  if (stage === null || stage.kind !== 'whisper' || placed === null) return [];
  return stage.targets.flatMap((target) => {
    if (!placed.points.includes(target.point)) return [];
    const name = spriteOfShape(target.shape);
    const disc: SceneTarget = { id: target.id, point: target.point, r: placed.snapshot.radius, colour: colourOf(name) };
    return [withSpriteArt(disc, name)];
  });
}

/**
 * The owner's image of a whisper target once it has loaded (art-and-theme task 4): a spirit is centred on its point, and a path
 * option is drawn as the lantern it borrows, with the lit lantern's glow. Without the file the disc stays.
 */
export function withSpriteArt(target: SceneTarget, name: SpriteName): SceneTarget {
  switch (name) {
    case 'spirit-blue':
    case 'spirit-gold':
      return withTargetArt(target, name, SPIRIT_IMAGE);
    case 'lantern-lit':
      return withTargetArt(target, name, LANTERN_IMAGE, LANTERN_GLOW);
    case 'lantern-unlit':
      return withTargetArt(target, name, LANTERN_IMAGE);
    default:
      return target;
  }
}

/** A key of the Whisper Glade targets that changes when the placement changes, so the scene is updated only then. */
export function whisperSceneKey(state: GardenState): string {
  const points = state.placed?.points.map((point) => `${point.x},${point.y}`).join(';') ?? '';
  return `whisper:${state.rounds}:${state.placed?.snapshot.radius ?? 0}:${points}`;
}
