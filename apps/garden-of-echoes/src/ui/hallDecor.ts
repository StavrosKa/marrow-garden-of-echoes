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
/** The doorway light of an open door: the glow of `lanternGlow` at its fullest. */
const DOORWAY_ALPHA = 0.6;

export interface HallDecorInput {
  readonly state: GardenState;
  readonly frame: ProjectionFrame;
  readonly content: WhisperHallContent;
  readonly lighting: HallLighting;
  /** The session time, which the lighting and the flicker run on, so Pause freezes both (Req 8.3). */
  readonly sessionMs: number;
  readonly motion: MotionLevel;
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
}

/** The door in front of the hall fills the middle of the screen; the back door stands on the far wall, behind the targets. */
const ENTRANCE_BOX: DoorBox = { left: 41, top: 18, width: 18, height: 70 };
const BACK_BOX: DoorBox = { left: 45, top: 40, width: 10, height: 44 };

/** The frame and the leaf of one door, as two elements: the leaf narrows from its hinge as the door opens. */
function doorItems(id: 'entrance' | 'back', box: DoorBox, view: DoorView, motion: MotionLevel): LayerItem[] {
  const frameColour = spriteSlot('hall-backdoor-frame').drawable[0]?.colour ?? colourNumber('grey4');
  const leafColour = spriteSlot('hall-backdoor-leaf').drawable[0]?.colour ?? colourNumber('grey2');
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
  const { state, frame, content, lighting, sessionMs, motion } = input;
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
    items.push(...doorItems('back', BACK_BOX, back, motion));
    const unlit = spriteSlot('candle-unlit').drawable[0]?.colour ?? colourNumber('grey6');
    const litColour = spriteSlot('candle-lit').drawable[0]?.colour ?? colourNumber('lanternWarm');
    content.candles.slots.forEach((slot, index) => {
      const at = worldToScreen(placeholderPointOf(slot), view, frame);
      if (at === null) return;
      const light = candleLight(lighting, index, sessionMs, motion);
      const lit = light > 0;
      const colour = lit ? clampedColour(unclippedLight(litColour, light, 1)) : unlit;
      items.push({
        key: `candle-${index}`,
        attributes: { 'data-candle': String(index), 'data-lit': lit ? 'yes' : 'no', 'data-light': light.toFixed(2), 'aria-hidden': 'true' },
        style: {
          position: 'absolute',
          left: `${(at.x / frame.aspect) * PERCENT}%`,
          top: `${at.y * PERCENT}%`,
          width: `${((CANDLE_RADIUS * 2) / frame.aspect) * PERCENT}%`,
          height: `${CANDLE_RADIUS * 2 * PERCENT * 2}%`,
          transform: 'translate(-50%, -50%)',
          'pointer-events': 'none',
          'border-radius': '0.2em',
          'background-color': cssColour(colour),
          'box-shadow': lit ? `0 0 1.6vmin ${rgba(colourNumber('lanternGlow'), 0.55 * Math.min(1, light))}` : 'none',
        },
      });
    });
  }

  for (const target of drawnTargetsOf(state, frame, state.view.interaction)) {
    if (target.shape !== 'echo' || target.centre === null) continue;
    const mark = content.echoes.objects[target.index]?.mark;
    if (mark === undefined) continue;
    const colour = cssColour(target.lit ? colourNumber('lanternGlow') : colourNumber('grey5'));
    const size = target.radius * 2 * MARK_SHARE;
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
        filter: target.lit ? `drop-shadow(0 0 1.4vmin ${cssColour(colourNumber('lanternGlow'))})` : 'none',
        ...markStyle(mark, colour),
      },
    });
  }

  if (entrance.visible) items.push(...doorItems('entrance', ENTRANCE_BOX, entrance, motion));
  return items;
}

