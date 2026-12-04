// The decoration of the hall in the DOM (hall-level design 2.9; requirements 2.1, 3.3, 8.2 to 8.4, 9.3, 9.4, 10.1): the two doors,
// the six candles, the warmth of the room and the shape mark of each echo object, with the glow of the note. They are plain
// elements over the Pixi scene, in both camera and simulated input, so nothing essential exists only inside the canvas
// (Req 14.3) and the world-view package needs no new shape. Each element is a `LayerItem` that the frame loop paints. Every
// change of light is a CSS transition of at least HALL_TUNING.candleEaseMs, so nothing flashes (Req 9.7). Colours come from the
// sprite slots and the theme, and the shapes are placeholders until the art arrives (Req 15.6).
import type { MotionLevel } from 'marrow/core';
import { worldToScreen, type ProjectionFrame, type View } from 'world-view';
import { travelDistanceOf } from '../session/machine';
import { drawnTargetsOf, placeholderPointOf, type GardenState } from '../session/stageDriver';
import { spriteSlot } from '../scene/spriteSlot';
import { artCssOf, artOf } from '../scene/artStore';
import { ECHO_IMAGE } from '../scene/targetArt';
import { TARGET_VISUAL_RATIO } from '../scene/sceneSetup';
import { DOOR_TARGET_ID } from '../stages/whisper-hall/rules';
import type { EchoMark, WhisperHallContent } from '../stages/whisper-hall/content';
import { backDoorView, entranceDoorView, type DoorView } from '../stages/whisper-hall/backDoor';
import { candleLight, warmthLevel, type HallLighting } from '../stages/whisper-hall/lighting';
import { HALL_TUNING } from '../stages/whisper-hall/tuning';
import { clampedColour, unclippedLight } from '../stages/lantern-glade/scene';
import { colourNumber } from './theme';
import type { LayerItem } from './cameraLayer';

const PERCENT = 100;
/** The warmth of the room at its fullest: the alpha of the amber wash over the hall. */
const WARM_WASH_ALPHA = 0.28;
/** The radius of a candle on the screen, in play-area heights. */
const CANDLE_RADIUS = 0.022;
/** The mark of an echo object is this share of its hit radius across. */
const MARK_SHARE = 1.3;
/**
 * Over the owner's orb the mark is smaller, so the orb and its swirl show around it (owner's choice, 2026-12-02); it stays the
 * size of a hit radius across, large enough to tell the shapes apart (hall-level Req 9.3).
 */
const MARK_SHARE_ON_ORB = 0.5;
/** The doorway light of an open door: the glow of `lanternGlow` at its fullest. */
const DOORWAY_ALPHA = 0.6;
/** The owner's candle is drawn this much larger than the placeholder, since its file has a margin around the candle. */
const CANDLE_ART_SCALE = 1.4;
/** One turn of the echo swirl in Full motion, in session milliseconds; Gentle turns at half the speed. */
const SWIRL_TURN_MS = 12000;
/** The opacity of the swirl of an echo object that is not lit. */
const SWIRL_DIM = 0.7;

/** The swirl's angle in degrees: one turn per SWIRL_TURN_MS of session time, half as fast in Gentle, still in Reduced. */
export function swirlAngle(sessionMs: number, motion: MotionLevel): number {
  if (motion === 'reduced') return 0;
  const speed = motion === 'gentle' ? 0.5 : 1;
  return (((sessionMs * speed) / SWIRL_TURN_MS) * 360) % 360;
}

export interface HallDecorInput {
  readonly state: GardenState;
  readonly frame: ProjectionFrame;
  readonly content: WhisperHallContent;
  readonly lighting: HallLighting;
  /** The session time, which the lighting and the flicker run on, so Pause freezes both (Req 8.3). */
  readonly sessionMs: number;
  readonly motion: MotionLevel;
  /** The backdrop the scene is drawn with this frame; the far trees are drawn here only in the door backdrop. */
  readonly backdrop?: 'lantern' | 'whisper' | 'door' | 'hall' | 'bloom';
}

/** A 0xRRGGBB colour as a CSS hex string. */
export function cssColour(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/** The colour of a CSS rgba() from a 0xRRGGBB colour and an alpha. */
function rgba(value: number, alpha: number): string {
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${a.toFixed(3)})`;
}

const ease = `${HALL_TUNING.candleEaseMs}ms ease`;
const TRANSITION = `background-color ${ease}, filter ${ease}, opacity ${ease}, box-shadow ${ease}, transform ${ease}`;

/** The geometry of a door in play-area percentages: where its frame sits on the wall or on the screen. */
interface DoorBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  /** The art fills the whole box, stretched taller than its file ratio (owner, 2026-12-04). */
  readonly fill?: true;
}

/**
 * The back door stands on the far wall, behind the targets, filling the wall's arched window (owner, 2026-12-04): its width
 * is the window's, and it is stretched up to the top of the arch, so its foot sits on the sill.
 */
const BACK_BOX: DoorBox = { left: 39.3, top: 11.5, width: 21.2, height: 79, fill: true };

/**
 * The hall in front of the door step (owner, 2026-12-04): once the stone arch is done, the house stands at the arch, at three times
 * the width it had among the far trees (48% of the screen), its foot on the arch's foot; the arch was measured on the screen at the
 * door's stop. Its door is the owner's door, sized so the leaf's opening covers the house's own door.
 */
/**
 * The owner's growth of the house (2026-12-04): the house, its door and the handle's ring are drawn this many times larger than
 * the far-trees size (8%). It was 2 at first, and the owner asked for three times that again, so it is 6 now.
 */
const HOUSE_GROWTH = 6;
/**
 * The far trees of the door backdrop, in play-area percentages: forest-fartrees-b (3840 x 1281) zoomed by 1 / 0.86 from the top
 * centre, its width spanning -0.2326..1.1977 of the play area and its foot at 97.67% of the height.
 */
const FAR_TREES_BOX = { left: '-23.26%', top: '12.91%', width: '142.6%', height: '84.76%' } as const;
/** The handle's ring is drawn at this share of its hit diameter, so the target is small on the handle (owner, 2026-12-04). */
const HANDLE_RING_SHARE = 0.3;
const HOUSE = { centreX: 49.71, bottom: 99.2, width: 8 * HOUSE_GROWTH } as const;
/** The house's own door in hall-exterior (0 to 1 of the file), and the handle in hall-door-leaf, measured on the delivered files. */
const HOUSE_DOOR = { x0: 0.447, y0: 0.598, x1: 0.528, y1: 0.784 } as const;
const LEAF_HANDLE = { x: 0.633, y: 0.626 } as const;
/** Width over height of hall-exterior and of the door files (1600 x 937, 907 x 1400). */
const HOUSE_FILE_RATIO = 1600 / 937;
const DOOR_FILE_RATIO = 907 / 1400;

/** The house box, the door box and the handle, in play-area percentages, for the play area's aspect. */
export function entranceGeometry(aspect: number): { house: DoorBox; door: DoorBox; handle: { x: number; y: number } } {
  const houseHeight = (HOUSE.width * aspect) / HOUSE_FILE_RATIO;
  const house = { left: HOUSE.centreX - HOUSE.width / 2, top: HOUSE.bottom - houseHeight, width: HOUSE.width, height: houseHeight };
  const { opening } = DOOR_ART.entrance;
  const width = ((HOUSE_DOOR.x1 - HOUSE_DOOR.x0) * HOUSE.width) / (opening.x1 - opening.x0);
  const height = (width * aspect) / DOOR_FILE_RATIO;
  const centreX = house.left + ((HOUSE_DOOR.x0 + HOUSE_DOOR.x1) / 2) * HOUSE.width;
  const bottom = house.top + HOUSE_DOOR.y1 * houseHeight;
  const door = { left: centreX - (width * (opening.x0 + opening.x1)) / 2, top: bottom - opening.y1 * height, width, height };
  return { house, door, handle: { x: door.left + LEAF_HANDLE.x * width, y: door.top + LEAF_HANDLE.y * height } };
}

/** The art files of each door, and the opening of its leaf in the file (0 to 1 on each axis, measured on the delivered files). */
const DOOR_ART = {
  entrance: { frame: 'hall-door-frame', leaf: 'hall-door-leaf', opening: { x0: 0.293, y0: 0.242, x1: 0.703, y1: 0.939 } },
  back: { frame: 'hall-backdoor-frame', leaf: 'hall-backdoor-leaf', opening: { x0: 0.216, y0: 0.124, x1: 0.792, y1: 0.931 } },
} as const;

/**
 * The owner's door (art-and-theme task 4), as three elements: the doorway light in the opening, the leaf, which narrows from
 * its hinge at the left of the opening, and the frame over both. The box keeps its width and its bottom, and its height
 * follows the file's ratio. Undefined until both files have loaded.
 */
function doorArtItems(id: 'entrance' | 'back', box: DoorBox, view: DoorView, motion: MotionLevel, aspect: number): LayerItem[] | undefined {
  const files = DOOR_ART[id];
  const frameArt = artCssOf(files.frame);
  const leafArt = artCssOf(files.leaf);
  if (frameArt === undefined || leafArt === undefined) return undefined;
  const fitted = box.fill ? box.height : Math.min(box.height, ((box.width / PERCENT) * aspect * PERCENT) / (frameArt.width / frameArt.height));
  const top = box.top + box.height - fitted;
  const { opening } = files;
  const place = (left: number, y: number, width: number, height: number) => ({
    position: 'absolute',
    left: `${left}%`,
    top: `${y}%`,
    width: `${width}%`,
    height: `${height}%`,
    'pointer-events': 'none',
  });
  const open = view.leaf.toFixed(2);
  const picture = (url: string) => ({ 'background-image': url, 'background-size': '100% 100%', 'background-repeat': 'no-repeat' });
  return [
    {
      key: `door-${id}`,
      attributes: { 'data-door': id, 'data-open': open, 'data-glow': view.glow.toFixed(2), 'data-motion': motion, 'data-art': 'yes', 'aria-hidden': 'true' },
      style: {
        ...place(
          box.left + box.width * opening.x0,
          top + fitted * opening.y0,
          box.width * (opening.x1 - opening.x0),
          fitted * (opening.y1 - opening.y0),
        ),
        'border-radius': '50% 50% 0 0 / 30% 30% 0 0',
        'background-color': rgba(colourNumber('lanternGlow'), DOORWAY_ALPHA * view.glow),
        transition: TRANSITION,
      },
    },
    {
      key: `door-${id}-leaf`,
      attributes: { 'data-door-leaf': id, 'data-open': open, 'aria-hidden': 'true' },
      style: {
        ...place(box.left, top, box.width, fitted),
        ...picture(leafArt.url),
        'transform-origin': `${(opening.x0 * PERCENT).toFixed(1)}% center`,
        transform: `scaleX(${(1 - view.leaf).toFixed(3)})`,
        opacity: view.leaf >= 1 ? '0' : '1',
        transition: TRANSITION,
      },
    },
    {
      key: `door-${id}-frame`,
      attributes: { 'data-door-frame': id, 'aria-hidden': 'true' },
      style: { ...place(box.left, top, box.width, fitted), ...picture(frameArt.url) },
    },
  ];
}

/** The frame and the leaf of one door, as two elements: the leaf narrows from its hinge as the door opens. */
function doorItems(id: 'entrance' | 'back', box: DoorBox, view: DoorView, motion: MotionLevel, aspect: number): LayerItem[] {
  const art = doorArtItems(id, box, view, motion, aspect);
  if (art !== undefined) return art;
  const frameColour = spriteSlot(DOOR_ART[id].frame).drawable[0]?.colour ?? colourNumber('grey4');
  const leafColour = spriteSlot(DOOR_ART[id].leaf).drawable[0]?.colour ?? colourNumber('grey2');
  const place = {
    position: 'absolute',
    left: `${box.left}%`,
    top: `${box.top}%`,
    width: `${box.width}%`,
    height: `${box.height}%`,
    'pointer-events': 'none',
    'border-radius': '40% 40% 0 0 / 22% 22% 0 0',
    transition: TRANSITION,
  };
  const open = view.leaf.toFixed(2);
  return [
    {
      key: `door-${id}`,
      attributes: { 'data-door': id, 'data-open': open, 'data-glow': view.glow.toFixed(2), 'data-motion': motion, 'aria-hidden': 'true' },
      style: {
        ...place,
        'background-color': rgba(colourNumber('lanternGlow'), DOORWAY_ALPHA * view.glow),
        'box-shadow': `inset 0 0 0 0.5vmin ${cssColour(frameColour)}`,
      },
    },
    {
      key: `door-${id}-leaf`,
      attributes: { 'data-door-leaf': id, 'data-open': open, 'aria-hidden': 'true' },
      style: {
        ...place,
        'background-color': cssColour(leafColour),
        'transform-origin': 'left center',
        transform: `scaleX(${(1 - view.leaf).toFixed(3)})`,
        opacity: view.leaf >= 1 ? '0' : '1',
      },
    },
  ];
}

/** The clip of each shape mark: a ring is a round outline, a diamond and a triangle are filled shapes. */
function markStyle(mark: EchoMark, colour: string): Record<string, string> {
  switch (mark) {
    case 'ring':
      return { 'border-radius': '50%', 'background-color': 'transparent', 'box-shadow': `inset 0 0 0 0.45vmin ${colour}` };
    case 'diamond':
      return { 'background-color': colour, 'clip-path': 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' };
    case 'triangle':
      return { 'background-color': colour, 'clip-path': 'polygon(50% 5%, 100% 95%, 0% 95%)' };
  }
}

/**
 * The elements of the hall for this frame, in drawing order: the warm wash, the back door, the candles, the shape marks of the
 * echo objects, and the door in front of the hall. It is empty outside the hall and its two doors.
 */
export function hallDecorOf(input: HallDecorInput): LayerItem[] {
  const { state, frame, content, lighting, sessionMs, motion, backdrop } = input;
  const items: LayerItem[] = [];
  const back = backDoorView(state.session, motion);
  const entrance = entranceDoorView(state.session, motion);
  const view: View = { travel: travelDistanceOf(state.session), head: state.view.live };

  if (back.visible) {
    const warmth = warmthLevel(lighting, sessionMs);
    items.push({
      key: 'hall-warmth',
      attributes: { 'data-warmth': warmth.toFixed(2), 'aria-hidden': 'true' },
      style: {
        position: 'absolute',
        left: '0',
        top: '0',
        width: '100%',
        height: '100%',
        'pointer-events': 'none',
        background: `radial-gradient(ellipse at 50% 80%, ${rgba(colourNumber('lanternWarm'), WARM_WASH_ALPHA * warmth)} 0%, ${rgba(colourNumber('lanternWarm'), 0)} 75%)`,
      },
    });
    items.push(...doorItems('back', BACK_BOX, back, motion, frame.aspect));
    const unlit = spriteSlot('candle-unlit').drawable[0]?.colour ?? colourNumber('grey6');
    const litColour = spriteSlot('candle-lit').drawable[0]?.colour ?? colourNumber('lanternWarm');
    const unlitArt = artCssOf('candle-unlit');
    const litArt = artCssOf('candle-lit');
    content.candles.slots.forEach((slot, index) => {
      const at = worldToScreen(placeholderPointOf(slot), view, frame);
      if (at === null) return;
      const light = candleLight(lighting, index, sessionMs, motion);
      const lit = light > 0;
      const colour = lit ? clampedColour(unclippedLight(litColour, light, 1)) : unlit;
      const art = lit ? litArt : unlitArt;
      const scale = art === undefined ? 1 : CANDLE_ART_SCALE;
      const glow = rgba(colourNumber('lanternGlow'), 0.55 * Math.min(1, light));
      // The owner's candle (art-and-theme task 4): the lit or the unlit file, with the light as a glow around its shape.
      const look: Record<string, string> =
        art === undefined
          ? { 'border-radius': '0.2em', 'background-color': cssColour(colour), 'box-shadow': lit ? `0 0 1.6vmin ${glow}` : 'none' }
          : { 'background-image': art.url, 'background-size': '100% 100%', 'background-repeat': 'no-repeat', filter: lit ? `drop-shadow(0 0 1.6vmin ${glow})` : 'none' };
      items.push({
        key: `candle-${index}`,
        attributes: { 'data-candle': String(index), 'data-lit': lit ? 'yes' : 'no', 'data-light': light.toFixed(2), 'data-art': art === undefined ? 'no' : 'yes', 'aria-hidden': 'true' },
        style: {
          position: 'absolute',
          left: `${(at.x / frame.aspect) * PERCENT}%`,
          top: `${at.y * PERCENT}%`,
          width: `${((CANDLE_RADIUS * 2 * scale) / frame.aspect) * PERCENT}%`,
          height: `${CANDLE_RADIUS * 2 * scale * PERCENT * 2}%`,
          transform: 'translate(-50%, -50%)',
          'pointer-events': 'none',
          ...look,
        },
      });
    });
  }

  // The scene draws the echo objects as the owner's orb once it has loaded (scene/targetArt.ts).
  const orbShown = artOf('echo-orb') !== undefined;
  for (const target of drawnTargetsOf(state, frame, state.view.interaction)) {
    if (target.shape !== 'echo' || target.centre === null) continue;
    const mark = content.echoes.objects[target.index]?.mark;
    if (mark === undefined) continue;
    const swirl = artCssOf('echo-swirl');
    if (swirl !== undefined) {
      // The swirl inside the orb (art-and-motion.md, "Art files"): the orb's size and centre, turned on the session clock, so
      // Pause and the tracking hold stop it; it does not turn in Reduced motion.
      const side = target.radius * ECHO_IMAGE.size;
      items.push({
        key: `swirl-${target.id}`,
        attributes: { 'data-swirl': target.id, 'data-angle': swirlAngle(sessionMs, motion).toFixed(1), 'aria-hidden': 'true' },
        style: {
          position: 'absolute',
          left: `${(target.centre.x / frame.aspect) * PERCENT}%`,
          top: `${target.centre.y * PERCENT}%`,
          width: `${(side * PERCENT) / frame.aspect}%`,
          height: `${side * PERCENT}%`,
          transform: `translate(-50%, -50%) rotate(${swirlAngle(sessionMs, motion).toFixed(1)}deg)`,
          'pointer-events': 'none',
          'background-image': swirl.url,
          'background-size': '100% 100%',
          'background-repeat': 'no-repeat',
          opacity: target.lit ? '1' : String(SWIRL_DIM),
          transition: `opacity ${ease}`,
        },
      });
    }
    // Over the orb an unlit mark is bone with a thin night shadow, so it reads against the violet swirl.
    const colour = cssColour(target.lit ? colourNumber('lanternGlow') : colourNumber(orbShown ? 'bone' : 'grey5'));
    const unlitFilter = orbShown ? `drop-shadow(0 0 0.3vmin ${cssColour(colourNumber('night'))})` : 'none';
    const size = target.radius * 2 * (orbShown ? MARK_SHARE_ON_ORB : MARK_SHARE);
    items.push({
      key: `mark-${target.id}`,
      attributes: { 'data-mark': mark, 'data-for': target.id, 'data-lit': target.lit ? 'yes' : 'no', 'aria-hidden': 'true' },
      style: {
        position: 'absolute',
        left: `${(target.centre.x / frame.aspect) * PERCENT}%`,
        top: `${target.centre.y * PERCENT}%`,
        width: `${(size * PERCENT) / frame.aspect}%`,
        height: `${size * PERCENT}%`,
        transform: 'translate(-50%, -50%)',
        'pointer-events': 'none',
        transition: TRANSITION,
        filter: target.lit ? `drop-shadow(0 0 1.4vmin ${cssColour(colourNumber('lanternGlow'))})` : unlitFilter,
        ...markStyle(mark, colour),
      },
    });
  }

  // The far trees beside the house, drawn here so the house stands in front of them (owner, 2026-12-04). The canvas layers
  // are all in front of this element, so the house could not be drawn over them there. Their box is the door backdrop's
  // zoom of forest-fartrees-b: it spans -0.23..1.20 of the width, with its foot at 97.7% of the height.
  const farTrees = backdrop === 'door' ? artCssOf('forest-fartrees-b') : undefined;
  if (farTrees !== undefined) {
    items.push({
      key: 'door-far-trees',
      attributes: { 'data-far-trees': 'yes', 'aria-hidden': 'true' },
      style: {
        position: 'absolute',
        ...FAR_TREES_BOX,
        'pointer-events': 'none',
        'background-image': farTrees.url,
        'background-size': '100% 100%',
        'background-repeat': 'no-repeat',
      },
    });
  }

  // While the player holds the stone arch, neither the house nor its door is there yet (owner, 2026-12-04).
  const atArch = state.session.phase === 'AT_DOOR' && !(state.stage?.kind === 'hall-door' && state.stage.rule.phase === 'door');
  if (entrance.visible && !atArch) {
    const geometry = entranceGeometry(frame.aspect);
    const house = artCssOf('hall-exterior');
    if (house !== undefined) {
      const { left, top, width, height } = geometry.house;
      items.push({
        key: 'hall-house',
        attributes: { 'data-house': 'yes', 'aria-hidden': 'true' },
        style: {
          position: 'absolute',
          left: `${left}%`,
          top: `${top}%`,
          width: `${width}%`,
          height: `${height}%`,
          'pointer-events': 'none',
          'background-image': house.url,
          'background-size': '100% 100%',
          'background-repeat': 'no-repeat',
        },
      });
    }
    items.push(...doorItems('entrance', geometry.door, entrance, motion, frame.aspect));
    // The canvas draws the handle's target under these elements, so its ring is drawn again over the door.
    const handle = drawnTargetsOf(state, frame, state.view.interaction).find((target) => target.id === DOOR_TARGET_ID);
    if (handle?.centre != null && state.session.phase === 'AT_DOOR') {
      const side = handle.radius * 2 * TARGET_VISUAL_RATIO * HANDLE_RING_SHARE;
      items.push({
        key: 'hall-handle',
        attributes: { 'data-handle': 'yes', 'aria-hidden': 'true' },
        style: {
          position: 'absolute',
          left: `${(handle.centre.x / frame.aspect) * PERCENT}%`,
          top: `${handle.centre.y * PERCENT}%`,
          width: `${(side * PERCENT) / frame.aspect}%`,
          height: `${side * PERCENT}%`,
          transform: 'translate(-50%, -50%)',
          'pointer-events': 'none',
          'border-radius': '50%',
          'box-shadow': `0 0 0 0.3vmin ${cssColour(colourNumber('lanternGlow'))}, 0 0 1.4vmin ${cssColour(colourNumber('lanternGlow'))}`,
        },
      });
    }
  }
  return items;
}

