// The stage screen of the ?start shortcut (garden-level design 2.7, 3; requirements 4, 18, 20, 22). Simulated input over
// the whole frame, and no camera. The frame loop does three things: marrow's clocks give the time, marrow's Pointer
// Source gives the pointer, and stepGarden does the rest. The Scene Manager (Pixi, loaded when the screen starts) draws
// the forest and the lanterns, and the DOM draws the one instruction line, the label and the entry title. Each lantern
// also has a transparent DOM marker at its position, so a test can aim at it.
import { useEffect, useReducer, useRef, useState, type ReactElement } from 'react';
import type { CSSProperties } from 'react';
import {
  createHeadView,
  makeMapping,
  stepClocks,
  stepHeadView,
  TUNING as MARROW_TUNING,
  type HeadViewInput,
  type Mapping,
  type MotionLevel,
  type PointerInput,
  type PoseLandmarks,
  type Vec2,
} from 'marrow/core';
import { createPointerSource, type PoseSource } from 'marrow/input';
import { createSettingsStore, MarrowCopyProvider, TrackingLostOverlay, type SettingsStore } from 'marrow/react';
import { gardenMarrowCopy } from '../copy/gardenMarrowCopy';
import type { CameraPlay } from '../input/cameraPlay';
import { paintLayer, type LayerItem } from './cameraLayer';
import { createLowRate, createQuietHint, stepLowRate, stepQuietHint, takeHint } from '../session/lowRate';
import type { InputFrameStep } from '../session/inputFrame';
import type { ProjectionFrame } from 'world-view';
import { TUNING as WORLD_TUNING } from 'world-view';
import type { SceneManager } from 'world-view/pixi';
import { artReady } from '../scene/artStore';
import { stepReveal } from '../scene/reveal';
import { createAmbient, stepAmbient } from '../scene/ambient';
import { createGameParticles } from './gameParticles';
import { createGardenAudio, type GardenAudio } from '../audio/gardenAudio';
import { createTonePlayer } from '../audio/tonePlayer';
import { loadSegments } from '../journeys/journeys';
import segmentsJson from '../journeys/segments.json';
import { APP_SESSION_TUNING, headScaleOf } from '../session/tuning';
import { HALL_TUNING } from '../stages/whisper-hall/tuning';
import { createLighting, withCandlesLit, withRoomWarmed, type HallLighting } from '../stages/whisper-hall/lighting';
import { hallDecorOf } from './hallDecor';
import { bloomMarkItems, bloomPictureOf, paintSvg } from './bloomDecor';
import { browserGardenStore, loadGarden, saveGarden, type GardenStore } from '../stages/bloom/gardenStore';
import type { ControlId } from '../stages/bloom/rules';
import type { GardenCopyKey } from '../copy/garden';
import type { SessionEvent } from '../session/machine';
import { isPressKey, keyPointerOf, keyTargetsOf } from './keyboardTargets';
import { loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { loadWhisperGlade } from '../stages/whisper-glade/content';
import whisperGladeJson from '../stages/whisper-glade/content.json';
import { loadWhisperHall } from '../stages/whisper-hall/content';
import whisperHallJson from '../stages/whisper-hall/content.json';
import { loadBloom } from '../stages/bloom/content';
import bloomJson from '../stages/bloom/content.json';
import { lanternColoursOf } from '../stages/lantern-glade/scene';
import { hasWhisperArt } from '../stages/whisper-glade/scene';
import { colourNumber, theme } from './theme';
import {
  backdropOf,
  type Backdrop,
  COVER_TOKEN,
  frameDataOf,
  sceneKeyOf,
  sceneLayersOf,
  sceneTargetsOf,
  TARGET_VISUAL_RATIO,
} from '../scene/sceneSetup';
import {
  createGarden,
  drawnTargetsOf,
  instructionKeyOf,
  pointersAfterHold,
  stepGarden,
  type DrawnTarget,
  type GardenEnv,
  type GardenFrame,
  type GardenState,
} from '../session/stageDriver';
import type { StageId, TitleId } from '../session/stageOrder';
import { SIMULATED_WRISTS, wholeFrameReach } from '../session/wholeFrame';
import { browserFrames } from './frames';
import { textOf } from './copyLookup';
import { motionAt } from './motion';
import { InstructionLine } from './InstructionLine';
import { PauseScreen } from './PauseScreen';
import { PlayArea } from './PlayArea';
import { DwellRing, dwellRingsOf, RING_MARGIN } from './DwellRing';
import { flameRingCss, flameRingOf } from './flameRing';
import { NO_TRAILS, stepWispTrails, wispItems, type WispTrails } from './wisp';

/** The play area is 16:9, as the playground's is. The scene's aspect and the pointer's aspect are both this. */
const ASPECT = 16 / 9;
const CENTRE_Y = 0.5;
const NOT_VALID_POINTER = { wrist: 'right', valid: false } as const;
/** The head offset at rest. Literal zeros, so it is never -0. */
const REST_HEAD: Vec2 = { x: 0, y: 0 };
/** The pointer of a keyboard player between presses: valid, in the corner, outside every target. */
const KEY_REST_POINTER = { wrist: 'right', valid: true, pos: REST_HEAD } as const;
/** The simulated head reads no landmark: the pointer alone sets the offset (Req 6.7), so every landmark is left out as invalid. */
const NO_LANDMARK = { pos: REST_HEAD, valid: false } as const;
const NO_LANDMARKS: PoseLandmarks = {
  leftWrist: NO_LANDMARK,
  rightWrist: NO_LANDMARK,
  nose: NO_LANDMARK,
  leftShoulder: NO_LANDMARK,
  rightShoulder: NO_LANDMARK,
};
/** The head offset scaled by the motion level. A zero scale gives a literal zero, so it is never -0. */
function scaledHead(offset: Vec2, scale: number): Vec2 {
  return scale === 0 ? REST_HEAD : { x: offset.x * scale, y: offset.y * scale };
}
const REDUCED_QUERY = '(prefers-reduced-motion:reduce)';
const PERCENT = 100;
/** The centring of a marker on its target's centre. */
const CENTRED = 'translate(-50%, -50%)';

/**
 * The style of a target's marker (Req 5.6, 8.1). A lantern marker stays transparent, as before. Each whisper marker is a
 * visible shape, so its shape and not only its colour tells the targets apart: a blue drop, a gold leaf, the fireflies (a
 * round glow) and the candles (a tall block). Colours come from the theme.
 */
/**
 * The scale of the head offsets in a stage: the motion level's scale, and inside the hall the 0.6 of steering 8 as well, because
 * the walls are close (hall-level Req 3.2).
 */
export function stageHeadScale(motion: MotionLevel, stage: GardenState['stage']): number {
  return headScaleOf(motion) * (stage?.kind === 'hall' ? HALL_TUNING.hallHeadScale : 1);
}

export function markerStyleOf(shape: DrawnTarget['shape'], art = false): CSSProperties {
  // Once a whisper target's own image has loaded, the scene draws it with its symbol (art-and-theme task 4), so the marker
  // only holds the place, as a lantern's does.
  if (art) return { opacity: 0 };
  switch (shape) {
    case 'lantern':
      return { opacity: 0 };
    case 'drop':
      return { background: theme.grey6, borderRadius: '50% 50% 50% 0', transform: `${CENTRED} rotate(-45deg)` };
    case 'leaf':
      return { background: theme.lanternWarm, borderRadius: '0 50%' };
    case 'fireflies':
      return { background: theme.lanternGlow, borderRadius: '50%' };
    case 'candles':
      return { background: theme.grey7, borderRadius: '0.15em' };
    // The echo objects and the replay target are drawn by the scene (a disc) and by the hall decoration (the shape mark and the
    // glow), so their marker only holds the place for the tests and the keyboard (hall-level Req 9.3).
    case 'echo':
    case 'replay':
      return { opacity: 0 };
    // The Bloom controls are discs of the scene until task 5 gives them their marks; the marker holds the place.
    case 'draw':
    case 'stop':
    case 'undo':
    case 'reset':
    case 'save':
    case 'resetKeep':
    case 'resetClear':
      return { opacity: 0 };
  }
}

/**
 * The DOM items of the camera-mode play layer for one frame: a marker per drawn target and a dwell ring per ring of the ring
 * rule. Each item's geometry is the one the hit test and the drawing use (targetScreen, via drawnTargetsOf and dwellRingsOf).
 * The hands are wisps, painted on their own layer in both modes (wisp.ts, art-and-theme Req 5.6); they replace the orbs of 13.3.
 */
export function cameraLayerItems(state: GardenState, frame: ProjectionFrame): LayerItem[] {
  const targets = drawnTargetsOf(state, frame, state.view.interaction);
  const items: LayerItem[] = [];
  for (const target of targets) {
    if (target.centre === null) continue;
    items.push({
      key: `target-${target.id}`,
      attributes: { 'data-target': target.id, 'data-lit': target.lit ? 'yes' : 'no', 'data-active': target.active ? 'yes' : 'no', 'data-shape': target.shape, 'aria-hidden': 'true' },
      style: {
        position: 'absolute',
        left: `${(target.centre.x / ASPECT) * PERCENT}%`,
        top: `${target.centre.y * PERCENT}%`,
        width: `${(target.radius * 2 * PERCENT) / ASPECT}%`,
        height: `${target.radius * 2 * PERCENT}%`,
        transform: CENTRED,
        'border-radius': '50%',
        'pointer-events': 'none',
        ...(target.shape === 'lantern' ? { opacity: '0' } : {}),
      },
    });
  }
  // The ring has the simulated stage's look (flameRing.ts) and the same outer radius (Req 5.7).
  for (const ring of dwellRingsOf(state.dwell, targets)) {
    const size = (ring.radius + RING_MARGIN) * 2 * PERCENT;
    const flame = flameRingOf(ring.progress);
    items.push({
      key: `ring-${ring.id}`,
      attributes: { 'data-camera-ring': ring.id, 'data-progress': String(flame.progress), 'aria-hidden': 'true' },
      style: {
        position: 'absolute',
        left: `${(ring.centre.x / ASPECT) * PERCENT}%`,
        top: `${ring.centre.y * PERCENT}%`,
        width: `${size / ASPECT}%`,
        height: `${size}%`,
        transform: CENTRED,
        'pointer-events': 'none',
        ...flameRingCss(flame),
      },
    });
  }
  return items;
}

/** A seed for one session, so each play is different (the simulator and the tests give their own seeds). */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

function motionNow(): MotionLevel {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_QUERY).matches ? 'reduced' : 'full';
}

/**
 * The copy key of the instruction the player must act on now, or null (Req 15.3). An instruction is pending while the
 * session is entering a stage, playing it, in front of the hall door, or in Bloom, saved or not (bloom-garden Req 7.3).
 * Travel and celebration have none, so the quiet hint may show then.
 */
export function requiredLineOf(state: GardenState): string | null {
  const phase = state.session.phase;
  if (phase !== 'ENTERING' && phase !== 'PLAYING' && phase !== 'BLOOM' && phase !== 'SAVED' && phase !== 'AT_DOOR') return null;
  return instructionKeyOf(state);
}

/** Exit without an app above the stage: the page goes to its own address, which has no ?start value and so shows Home. */
function leaveToStartAddress(): void {
  window.location.assign(window.location.pathname);
}

/**
 * The opacity of the entry title over its time (Req 9.4, art-and-motion.md). It fades in and out over the world-view
 * fade length and is held in between. The timer is the session's time left in ENTERING.
 */
export function titleOpacity(timerMs: number): number {
  const fade = WORLD_TUNING.minFadeMs;
  const elapsed = APP_SESSION_TUNING.entryTitleMs - timerMs;
  return Math.max(0, Math.min(1, elapsed / fade, timerMs / fade));
}

/**
 * The reach a calibration gives the stage (task 13.2): the comfort grids of the active wrists, and the calibrated mapping.
 * Simulated input and ?start have no calibration, so they use the whole frame.
 */
export interface CalibratedReach {
  readonly grids: GardenEnv['reach']['grids'];
  readonly activeWrists: GardenEnv['reach']['activeWrists'];
  readonly mapping: Mapping;
}

/** The content and the reach of a run, built once for the screen. */
function environment(calibrated: CalibratedReach | null): GardenEnv {
  const reach: CalibratedReach = calibrated ?? { ...wholeFrameReach(ASPECT), activeWrists: SIMULATED_WRISTS };
  return {
    content: {
      lantern: loadLanternGlade(lanternJson),
      whisper: loadWhisperGlade(whisperGladeJson),
      hall: loadWhisperHall(whisperHallJson),
      bloom: loadBloom(bloomJson),
    },
    reach: { grids: reach.grids, activeWrists: reach.activeWrists, mapping: reach.mapping, frame: { aspect: ASPECT, sceneScale: 1 } },
  };
}

/** The pointer mapping of the play area: the whole play area is the screen, with gain 1 (marrow Req 6.3). */
const POINTER_MAPPING = makeMapping({ playAspect: ASPECT, frameAspect: ASPECT, gain: 1, centre: { x: ASPECT / 2, y: CENTRE_Y } });

/** A pose frame of the pointer source, or null before the first one. */
type Pose = ReturnType<PoseSource['latest']>;

/** The pointer of this frame: the right wrist of the pose frame, in screen units (simulated input). */
function pointerOf(pose: Pose): PointerInput[] {
  const wrist = pose?.landmarks.rightWrist;
  if (wrist === undefined || !wrist.valid) return [NOT_VALID_POINTER];
  return [{ wrist: 'right', valid: true, pos: POINTER_MAPPING.toScreen(wrist.pos) }];
}

/** The prefix of the settings this app keeps. The App and a bare ?start stage use the same store key (Req 17.4). */
export const SETTINGS_PREFIX = 'garden-of-echoes.';

/** The stage that a restart begins at (Req 24.5). */
const RESTART_STAGE: StageId = 'lantern-glade';

export interface GardenStageProps {
  readonly stage: StageId;
  readonly onNoSlot?: () => void;
  /** Leaves the stage for Home (Pause "Exit", Req 24.5). Left out, the page goes to its address without the ?start value. */
  readonly onExit?: () => void;
  /** The settings store of the app. Left out, the stage keeps its own store of the same key. */
  readonly settings?: SettingsStore;
  /** The calibrated reach of camera mode (task 13.2). Left out, the stage places from the whole frame. */
  readonly calibrated?: CalibratedReach | null;
  /** The camera play of camera mode (task 13.3). Left out, the stage reads the simulated pointer. */
  readonly camera?: CameraPlay | null;
  /** The tracking overlay's Recover, Try without camera and Exit (Req 23.7 to 23.9). */
  readonly onRecover?: () => void;
  readonly onTryWithout?: () => void;
  /** Pause's Recalibrate in camera mode: calibration runs again, and the stage starts over (13.3). */
  readonly onRecalibrate?: () => void;
  /** Where the garden is kept (bloom-garden design section 5.2). Left out, the browser's localStorage. */
  readonly gardenStore?: GardenStore;
}

export function GardenStage(props: GardenStageProps): ReactElement {
  const { onNoSlot, onExit, settings: settingsProp } = props;
  // A restart changes `plan`, which starts the frame loop again at RESTART_STAGE (Req 24.5, the same as Retry in 10.4).
  const [plan, setPlan] = useState({ stage: props.stage, count: 0 });
  const stage = plan.stage;
  const [ownSettings] = useState(() =>
    createSettingsStore({ prefix: SETTINGS_PREFIX, prefersReducedMotion: motionNow() === 'reduced' }),
  );
  const settings = settingsProp ?? ownSettings;
  // Pause is a suspension flag (Req 1.4, 1.5). The ref is what the frame loop reads, and the state draws the screen.
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  // "Continue with help" counts presses in a ref. The frame loop sends one help request for each new press.
  const helpRef = useRef(0);
  // The target a held Enter or Space keeps the simulated pointer on (hall-level Req 14.3). Simulated input only.
  const keyHeldRef = useRef<string | null>(null);
  const keyUsedRef = useRef(false);
  const helpSeenRef = useRef(0);
  // The level title on screen and the session time it has left (Req 9.4). It starts at the machine's titleShown effect.
  const titleRef = useRef<{ readonly title: TitleId; readonly timerMs: number } | null>(null);
  // The help offer "Want a hint?" (Req 7.3). It is on after the offerHelp output, and off when the presentation completes.
  const offerRef = useRef(false);
  // Whether the quiet light hint has been shown in this play (Req 16.2: once per session).
  const quietRef = useRef(createQuietHint());
  // The frame loop is set up once, so it reads the callback through a ref that holds the latest one.
  const noSlotRef = useRef(onNoSlot);
  noSlotRef.current = onNoSlot;
  const playRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GardenState | null>(null);
  // The session time of this play. It counts the session delta of each frame, so Pause holds it (Req 1.4). It is shown as
  // data-timer-ms on the stage element.
  const sessionClockRef = useRef(0);
  const envRef = useRef<GardenEnv | null>(null);
  // The calibrated reach the stage places from. The frame loop reads it when a run starts (on mount, or on a restart).
  const calibratedRef = useRef<CalibratedReach | null>(props.calibrated ?? null);
  calibratedRef.current = props.calibrated ?? null;
  // The camera play of camera mode (task 13.3). The frame loop reads its steps; the layer is written without React renders.
  const cameraRef = useRef<CameraPlay | null>(props.camera ?? null);
  cameraRef.current = props.camera ?? null;
  const layerRef = useRef<HTMLDivElement>(null);
  // The decoration of the hall, painted into this layer in both modes (hall-level design 2.9), and the light it follows.
  const decorRef = useRef<HTMLDivElement>(null);
  const wispRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<HTMLCanvasElement>(null);
  const lightingRef = useRef<HallLighting>(createLighting(0));
  // Bloom (bloom-garden design section 8): the picture of the plants, the keys that act at once, the event that a save sends on
  // the next frame, and the line a save leaves until the next action.
  const bloomSvgRef = useRef<SVGSVGElement>(null);
  const keyControlsRef = useRef<ControlId[]>([]);
  const keyLineRef = useRef(false);
  const pendingEventRef = useRef<SessionEvent | null>(null);
  const bloomLineRef = useRef<GardenCopyKey | null>(null);
  const storeRef = useRef<GardenStore>(props.gardenStore ?? browserGardenStore());
  // The tracking overlay shows while the camera's hold has shown it (Req 18.4, 23.7). It is state, so it changes rarely.
  const [trackingLost, setTrackingLost] = useState(false);
  const audioRef = useRef<GardenAudio | null>(null);
  const sceneRef = useRef<SceneManager | null>(null);
  const [, redraw] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    const area = playRef.current;
    if (area === null) return undefined;
    // The saved garden is loaded once for the run, and Bloom starts with it (bloom-garden Req 8.3, 9.1).
    const saved = loadGarden(storeRef.current);
    const env: GardenEnv = saved === null ? environment(calibratedRef.current) : { ...environment(calibratedRef.current), garden: saved };
    envRef.current = env;
    pendingEventRef.current = null;
    bloomLineRef.current = null;
    const segments = loadSegments(segmentsJson);
    gameRef.current = createGarden(segments, randomSeed());
    const audio = createGardenAudio(createTonePlayer(() => new AudioContext()));
    audioRef.current = audio;
    // The sound setting (Req 18.5, 18.6) reaches the audio at once, and the stage plays fully with it muted.
    const applySound = (): void => {
      const sound = settings.get();
      audio.setMuted(sound.mute);
      audio.setVolume(sound.volume);
    };
    applySound();
    const unsubscribe = settings.subscribe(applySound);
    const source = createPointerSource({ playArea: area, requestFrame: browserFrames.request, cancelFrame: browserFrames.cancel });
    void source.start();
    let last: number | null = null;
    let first = true;
    let lastPose: Pose = null;
    let seenCameraStep: InputFrameStep | null = null;
    // The rate watch and its hint belong to one play, so a restart starts both again (Req 16.2).
    let rate = createLowRate();
    quietRef.current = createQuietHint();
    let handle = 0;
    let alive = true;
    let sceneKey = '';
    // The session time of this play: the flicker of the lit lanterns runs on it (Req 17.2).
    sessionClockRef.current = 0;
    lightingRef.current = createLighting(env.content.hall.candles.slots.length);
    // The colour reveal of this play (art-and-theme Req 4.4). It only grows, and Whisper Glade keeps it.
    let reveal = 0;
    // The ambient motion of this play (art-and-theme Req 6.1, 6.2, 6.4): one clock on the session delta, read by the scene.
    const ambient = createAmbient();
    // The fireflies and the motes of this play, on their canvas (Req 6.3).
    const particles = particlesRef.current === null ? null : createGameParticles(particlesRef.current);
    let wispTrails: WispTrails = NO_TRAILS;
    // The head view of the simulated pointer (marrow's head view, Req 6.7). It is reset with each play.
    let headState = createHeadView();
    /** The backdrop the scene should show. It moves once, from the lantern forest to the Whisper Glade (Req 2.4). */
    let wanted: Backdrop = stage === 'lantern-glade' ? 'lantern' : stage === 'bloom' ? 'bloom' : 'whisper';

    const frameTargets = (state: GardenState) => drawnTargetsOf(state, env.reach.frame, state.view.interaction);
    const tick = (now: number): void => {
      if (!alive) return;
      const current = gameRef.current;
      if (current === null) return;
      const rawDt = last === null ? 0 : now - last;
      last = now;
      // Pause stops the presence clock and so the session clock too (marrow clocks). The motion setting is read here, so a
      // change in the Pause screen takes effect in this frame (Req 17.4).
      const paused = pausedRef.current;
      // Camera mode: the camera play's step is the frame. A step the stage has already used is skipped, so time is not
      // counted twice (13.3). Pause freezes the play's clock (Req 1.4).
      const play = cameraRef.current;
      if (play !== null) play.setPaused(paused);
      const cameraStep = play !== null ? play.last() : null;
      if (play !== null && (cameraStep === null || cameraStep === seenCameraStep)) {
        handle = browserFrames.request(tick);
        return;
      }
      seenCameraStep = cameraStep;
      const clocks =
        cameraStep !== null
          ? { presenceDt: cameraStep.presenceDt, sessionDt: cameraStep.sessionDt }
          : stepClocks(rawDt, { paused, hidden: document.hidden, holdActive: false }, MARROW_TUNING);
      // A new pose frame is one the source built since the last frame (by reference, design 9.7). The rate watch counts them
      // on the presence clock, so a pause does not count as a low rate (Req 16.1, 16.2).
      const pose = source.latest();
      const delivered = cameraStep !== null ? (cameraStep.newFrame ? 1 : 0) : pose !== null && pose !== lastPose ? 1 : 0;
      lastPose = pose;
      rate = stepLowRate(rate, { dtMs: clocks.presenceDt, delivered });
      const helpRequested = helpRef.current !== helpSeenRef.current;
      helpSeenRef.current = helpRef.current;
      // A held key keeps the simulated pointer on its target; otherwise the pointer is where the mouse or touch is.
      const keyed = cameraStep === null ? keyPointerOf(frameTargets(current), keyHeldRef.current) : null;
      const pointers = cameraStep !== null ? pointersAfterHold(cameraStep.pointers, cameraStep.holdActive) : keyed !== null ? [keyed] : pointerOf(pose);
      const pointer = pointers[0] ?? NOT_VALID_POINTER;
      // A keyboard player has no pointer between presses, so the released key is a pointer at rest, valid and outside every target:
      // that is what lifting a finger is to the dwell latch, and without it a new entry could never be selected. The head view
      // still reads the pointer as it was, so the head does not sway to the corner.
      const gamePointers = cameraStep === null && keyUsedRef.current && !pointer.valid ? [KEY_REST_POINTER] : pointers;
      const headInput: HeadViewInput = {
        mode: 'simulated',
        tuning: MARROW_TUNING,
        landmarks: NO_LANDMARKS,
        frameAspect: ASPECT,
        neutral: null,
        skip: false,
        playAspect: ASPECT,
        pointer: pointer.valid ? { valid: true, pos: pointer.pos } : { valid: false, pos: REST_HEAD },
      };
      const headStep =
        cameraStep !== null ? { state: headState, offset: cameraStep.headOffset } : stepHeadView(headState, headInput, clocks.presenceDt);
      headState = headStep.state;
      const motion = motionAt(settings);
      const holdActive = cameraStep?.holdActive ?? false;
      // A save that was read back sends gardenSaved in the next frame (bloom-garden design section 8.4).
      const pending = pendingEventRef.current;
      pendingEventRef.current = null;
      const keyControls = keyControlsRef.current;
      keyControlsRef.current = [];
      const keyLine = keyLineRef.current;
      keyLineRef.current = false;
      const frameInput: GardenFrame = {
        event: first ? { kind: 'startAt', stage } : pending,
        keyControls,
        keyLine,
        presenceDt: clocks.presenceDt,
        sessionDt: clocks.sessionDt,
        motion,
        suspension: { paused, holdActive },
        pointers: gamePointers,
        helpRequested,
        // Inside the hall the walls are close, so the head offsets are smaller still (hall-level Req 3.2, steering 8).
        head: scaledHead(headStep.offset, stageHeadScale(motion, current.stage)),
      };
      first = false;
      const step = stepGarden(env, current, frameInput);
      gameRef.current = step.state;
      // The quiet hint is taken only when no required line is pending, so it never replaces one (Req 15.3, 16.2).
      const required = requiredLineOf(step.state) !== null;
      let taken = false;
      if (!required) {
        const offer = takeHint(rate);
        rate = offer.state;
        taken = offer.shown;
      }
      // The hint clears when a required line returns or the session is saved, and never comes back (D2, Req 16.2).
      quietRef.current = stepQuietHint(quietRef.current, { taken, required, ended: step.state.session.phase === 'SAVED' });
      for (const effect of step.effects) {
        if (effect.kind === 'lanternLit') audio.playNote(effect.index);
        // The candles and the warmth of the hall start their eased rise at the session time of the effect (hall-level Req 8.2).
        if (effect.kind === 'candlesLit') lightingRef.current = withCandlesLit(lightingRef.current, effect.count, effect.total, sessionClockRef.current);
        if (effect.kind === 'roomWarmed') lightingRef.current = withRoomWarmed(lightingRef.current, effect.warmth, sessionClockRef.current);
        // An echo note of the hall sounds with its longer tail, in the playback and when the player enters it (hall-level Req 9).
        if (effect.kind === 'echoCue') {
          const note = env.content.hall.echoes.objects[effect.index]?.note;
          if (note !== undefined) audio.playEcho(effect.index, note);
        }
        // No usable slot (Req 10.6): the app shows the no-usable-slot screen in place of the stage.
        if (effect.kind === 'noSlot') noSlotRef.current?.();
        // A level title starts its time when the machine shows it (Req 9.4).
        if (effect.kind === 'session' && effect.effect.kind === 'titleShown') {
          titleRef.current = { title: effect.effect.title, timerMs: APP_SESSION_TUNING.entryTitleMs };
        }
        if (effect.kind === 'help' && effect.output.kind === 'offerHelp') offerRef.current = true;
        // "Save my garden": write, read back, and only then say "Saved" and move the session (bloom-garden Req 6.2, 6.3).
        if (effect.kind === 'bloom') {
          if (effect.event.kind === 'saveRequested' && step.state.stage?.kind === 'bloom') {
            const result = saveGarden(storeRef.current, step.state.stage.rule.garden);
            bloomLineRef.current = result === 'saved' ? 'bloom.saved' : 'bloom.unavailable';
            if (result === 'saved') pendingEventRef.current = { kind: 'gardenSaved' };
          } else {
            // The save line stays until the next action in the garden.
            bloomLineRef.current = null;
          }
        }
        if (effect.kind === 'attention' && effect.event.kind === 'presentationCompleted') offerRef.current = false;
      }
      // The title's time runs on the session clock, so a pause holds it (Req 9.4, art-and-motion.md).
      const titleNow = titleRef.current;
      if (titleNow !== null) {
        titleRef.current = { ...titleNow, timerMs: Math.max(0, titleNow.timerMs - frameInput.sessionDt) };
      }
      const nextBackdrop = backdropOf(step.state.session, frameInput.motion, wanted);
      if (nextBackdrop !== wanted) {
        wanted = nextBackdrop;
        sceneRef.current?.dispose();
        sceneRef.current = null;
        sceneKey = '';
        buildScene(wanted);
      }
      const scene = sceneRef.current;
      const key = sceneKeyOf(step.state);
      if (scene !== null && key !== sceneKey) {
        sceneKey = key;
        scene.setTargets(sceneTargetsOf(step.state));
      }
      // The lit lanterns flicker on the session clock, so Pause freezes the flicker with the session (Req 17.2, 17.3).
      sessionClockRef.current += clocks.sessionDt;
      // The sway and the fog drift run on the same session delta, so Pause, a hidden tab and the hold freeze them (Req 6.4, 6.5).
      stepAmbient(ambient, clocks.sessionDt, frameInput.motion);
      // The doors, the candles, the warmth and the marks of the echo objects, in the DOM, in both modes (hall-level design 2.9).
      const decor = decorRef.current;
      if (decor !== null) {
        paintLayer(decor, [
          ...hallDecorOf({
            state: step.state,
            frame: env.reach.frame,
            content: env.content.hall,
            lighting: lightingRef.current,
            sessionMs: sessionClockRef.current,
            motion: frameInput.motion,
            backdrop: wanted,
          }),
          ...bloomMarkItems(step.state, env.reach.frame),
        ]);
      }
      // The drawing area, the plants and the open stroke of Bloom (bloom-garden design section 8.2).
      const bloomSvg = bloomSvgRef.current;
      if (bloomSvg !== null) paintSvg(bloomSvg, bloomPictureOf({ state: step.state, frame: env.reach.frame, motion: frameInput.motion }));
      // An echo object whose cue is on shows its light on the disc as well (hall-level Req 9.4).
      if (scene !== null && step.state.stage?.kind === 'hall') {
        for (const target of frameTargets(step.state)) {
          if (target.shape === 'echo') scene.setTargetColour(target.id, colourNumber(target.lit ? 'lanternGlow' : 'grey6'));
        }
      }
      const lanternRule = step.state.stage?.kind === 'lantern' ? step.state.stage.rule : null;
      // The reveal follows the lanterns' light, which eases on the session clock, so Pause and the tracking hold freeze it.
      reveal = stepReveal(reveal, lanternRule);
      if (scene !== null && lanternRule !== null) {
        for (const lit of lanternColoursOf(lanternRule, sessionClockRef.current, frameInput.motion, colourNumber('lanternWarm'))) {
          scene.setTargetColour(lit.id, lit.colour);
        }
      }
      // The wisps of the hands or the mouse, with their short trails, in both modes and without a React render (Req 5.6).
      wispTrails = stepWispTrails(wispTrails, pointers, frameInput.motion);
      const wispLayer = wispRef.current;
      if (wispLayer !== null) paintLayer(wispLayer, wispItems(pointers, wispTrails, ASPECT));
      // The particles move on the ambient clock, so Pause, a hidden tab and the hold freeze them; Reduced has none (Req 6.3 to 6.5).
      particles?.step({
        targets: frameTargets(step.state),
        state: step.state,
        frame: env.reach.frame,
        hall: env.content.hall,
        lighting: lightingRef.current,
        sessionMs: sessionClockRef.current,
        timeMs: ambient.timeMs,
        motion: frameInput.motion,
        // Leaves fall in the two glades only (Req 6.8), grey until the reveal colours them.
        leaves: wanted === 'lantern' || wanted === 'whisper' || wanted === 'door',
        reveal,
      });
      if (play !== null) {
        // Camera mode writes the markers and rings to the DOM here, not through React (13.3).
        setTrackingLost(cameraStep?.overlayVisible ?? false);
        const layer = layerRef.current;
        if (layer !== null) paintLayer(layer, cameraLayerItems(step.state, env.reach.frame));
      } else {
        redraw();
      }
      handle = browserFrames.request(tick);
    };

    // The longest travel ends at the last segment's `to`, which bounds the backdrop of the scene (Req 2.4).
    const travelTo = Math.max(...Object.values(segments).map((segment) => segment.to));
    const idleSession = createGarden(segments).session;

    // The scene is built for one backdrop. A switch of backdrop (Req 2.4) disposes it and builds the next one, because the
    // Scene Manager takes its layers once. Only the latest build is kept: one that finishes after a newer build has started
    // is disposed, so two scenes never draw at once (two switches in a row, as at the hall door, raced before).
    let latestBuild = 0;
    const buildScene = (backdrop: Backdrop): void => {
      latestBuild += 1;
      const build = latestBuild;
      // The scene waits for the art for at most ART_TUNING.artWaitMs, so a slow file never holds the stage (art-and-theme Req 3.3).
      void Promise.all([import('world-view/pixi'), artReady()]).then(async ([pixi]) => {
        if (!alive) return;
        const scene = pixi.createSceneManager({
          host: area,
          layers: sceneLayersOf(backdrop),
          targets: [],
          sceneScale: 1,
          travelRange: { from: 0, to: travelTo },
          coverColour: colourNumber(COVER_TOKEN),
          targetVisualRatio: TARGET_VISUAL_RATIO,
          getFrame: () => {
            const state = gameRef.current;
            if (state === null) {
              return frameDataOf({ session: idleSession, active: [], shown: [], head: REST_HEAD, decorativeHead: REST_HEAD, reveal, imageMotion: ambient.groups });
            }
            const targets = frameTargets(state);
            return frameDataOf({
              session: state.session,
              active: targets.filter((target) => target.active).map((target) => target.id),
              shown: targets.map((target) => target.id),
              // The targets and their hit areas share the interaction head; the decorative layers follow the live one (steering 8).
              head: state.view.interaction,
              decorativeHead: state.view.live,
              reveal,
              imageMotion: ambient.groups,
            });
          },
        });
        await scene.start();
        if (!alive || build !== latestBuild) {
          scene.dispose();
          return;
        }
        sceneRef.current = scene;
      });
    };
    buildScene(wanted);
    handle = browserFrames.request(tick);
    return () => {
      alive = false;
      browserFrames.cancel(handle);
      particles?.dispose();
      unsubscribe();
      source.dispose();
      audio.dispose();
      sceneRef.current?.dispose();
      sceneRef.current = null;
      audioRef.current = null;
    };
  }, [stage, plan.count, settings]);

  // Escape opens Pause, and a second Escape closes it (Req 3.5). The listener belongs to the stage screen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      pausedRef.current = !pausedRef.current;
      setPaused(pausedRef.current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Shows the game again: the pause flag is cleared in the ref at once, so the next frame runs. */
  function resume(): void {
    pausedRef.current = false;
    setPaused(false);
  }

  /** "Continue with help" from Pause (Req 24.4): the stage resumes and gets one help request in its next frame (Req 7.5). */
  function continueWithHelp(): void {
    helpRef.current += 1;
    resume();
  }

  /** Restart and Recalibrate (Req 24.5): the stage begins again at RESTART_STAGE, with no confirmation. */
  function restart(): void {
    resume();
    setPlan((current) => ({ stage: RESTART_STAGE, count: current.count + 1 }));
  }

  /**
   * Recalibrate (Req 24.4, garden-level 13.3). In camera mode the App runs calibration again, and the stage starts over
   * from its beginning when it returns. In simulated input it begins the stage again, as before.
   */
  function recalibrate(): void {
    if (cameraRef.current !== null) {
      resume();
      props.onRecalibrate?.();
      return;
    }
    restart();
  }

  /** "Continue with help" in the stage (Req 7.3): one help request, for the next frame. */
  function requestHelp(): void {
    helpRef.current += 1;
  }

  const leave = onExit ?? leaveToStartAddress;

  const state = gameRef.current;
  const title = titleRef.current;
  const inRound = state !== null && state.session.phase === 'PLAYING' && (state.stage?.kind === 'lantern' || state.stage?.kind === 'whisper' || state.stage?.kind === 'hall');
  const env = envRef.current;
  const targets = state !== null && env !== null ? drawnTargetsOf(state, env.reach.frame, state.view.interaction) : [];
  // The dwell rings sit at the markers' centres, so they follow the head view the markers follow (Req 17.15).
  const keyTargets = keyTargetsOf(targets);
  // Stop has its own button that acts at once, so it is not also a held key (bloom-garden Req 2.7).
  const shownKeys = keyTargets.filter((key) => key.id !== 'bloom:stop');
  const rings = state !== null ? dwellRingsOf(state.dwell, targets) : [];
  // A save's line takes the place of the instruction until the next action (bloom-garden Req 6.2, 6.3, 10.6).
  const required = state === null ? null : (bloomLineRef.current ?? requiredLineOf(state));
  const bloomRule = state?.stage?.kind === 'bloom' ? state.stage.rule : null;
  return (
    <main
      className="garden-stage"
      data-phase={state?.session.phase ?? 'NONE'}
      data-stage={state?.session.stage ?? ''}
      data-travel-style={state?.session.travel?.part?.style ?? ''}
      data-travel-ms={state?.session.travel?.part?.elapsedMs ?? 0}
      data-travel-length={state?.session.travel?.part?.remainingMs ?? 0}
      data-timer-ms={sessionClockRef.current}
      data-head-x={state?.view.interaction.x ?? 0}
      data-live-head-x={state?.view.live.x ?? 0}
    >
      {props.camera ? null : <p className="garden-label">{textOf('label.simulated')}</p>}
      {/* The rows of text and buttons float over the top of the scene, which fills the window. */}
      <div className="garden-hud">
      {/* The title's row is always there, empty when no title shows, so the play area never moves when a title fades
          out (garden-level Req 13.1). */}
      <div className="garden-title-slot">
        {title !== null && title.timerMs > 0 ? (
          <h1 className="garden-title" style={{ opacity: titleOpacity(title.timerMs) }}>
            {textOf(title.title === 'lantern' ? 'title.lantern' : 'title.hall')}
          </h1>
        ) : null}
      </div>
      <InstructionLine
        required={required === null ? null : textOf(required)}
        quiet={quietRef.current.shown ? textOf('hint.light') : null}
      />
      </div>
      {/* Every button of the stage sits in one row in the top-left corner, under the input label (owner's request, 2026-12-03). */}
      <div className="garden-toolbar">
      {inRound ? (
        <div className="garden-help">
          {offerRef.current ? <p className="garden-help__offer">{textOf('help.offer')}</p> : null}
          <button type="button" className="garden-button" onClick={requestHelp}>
            {textOf('help.continue')}
          </button>
        </div>
      ) : null}
      {/* The keyboard buttons follow in the same row. In Bloom they are always there, with Stop in its place, so nothing moves
          when drawing starts (bloom-garden Req 2.7, 10.1). */}
      {(props.camera || keyTargets.length === 0) && bloomRule === null ? null : (
        <div className="garden-keys" role="group" aria-label={textOf(bloomRule !== null ? 'bloom.keys' : 'hall.keys')}>
          {props.camera ? null : (
            <>
              {shownKeys.map((key) => (
                <button
                  key={key.id}
                  type="button"
                  className="garden-button"
                  data-key-target={key.id}
                  aria-disabled={!key.active}
                  onKeyDown={(event) => {
                    if (!isPressKey(event.key)) return;
                    event.preventDefault();
                    if (!event.repeat) {
                      keyHeldRef.current = key.id;
                      keyUsedRef.current = true;
                    }
                  }}
                  onKeyUp={(event) => {
                    if (!isPressKey(event.key)) return;
                    event.preventDefault();
                    if (keyHeldRef.current === key.id) keyHeldRef.current = null;
                  }}
                  onBlur={() => {
                    if (keyHeldRef.current === key.id) keyHeldRef.current = null;
                  }}
                >
                  {textOf(key.nameKey)}
                </button>
              ))}
            </>
          )}
          {bloomRule === null ? null : (
            <>
              {/* Stop/Finish acts at once, by click, Enter or Space, in every input mode (bloom-garden Req 2.7). */}
              <button
                type="button"
                className="garden-button"
                data-bloom-key="stop"
                aria-disabled={bloomRule.mode !== 'drawing'}
                onClick={() => {
                  if (bloomRule.mode === 'drawing') keyControlsRef.current.push('stop');
                }}
              >
                {textOf('bloom.keyStop')}
              </button>
              {/* A keyboard player draws a seeded line (bloom-garden Req 10.2, owner decision 1 of design section 12). */}
              {props.camera ? null : (
                <button
                  type="button"
                  className="garden-button"
                  data-bloom-key="line"
                  aria-disabled={bloomRule.mode !== 'drawing'}
                  onClick={() => {
                    if (bloomRule.mode === 'drawing') keyLineRef.current = true;
                  }}
                >
                  {textOf('bloom.keyLine')}
                </button>
              )}
            </>
          )}
        </div>
      )}
      </div>
      <PlayArea aspect={ASPECT} areaRef={playRef} onPointerDown={() => audioRef.current?.start({ kind: 'pointerdown' })}>
        <svg
          ref={bloomSvgRef}
          className="garden-bloom"
          viewBox={`0 0 ${ASPECT} 1`}
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        />
        <div ref={decorRef} className="garden-decor" aria-hidden="true" />
        <canvas
          ref={particlesRef}
          className="garden-particles"
          data-particles=""
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        />
        {props.camera ? null : targets.map((target) =>
          target.centre === null ? null : (
            <div
              key={target.id}
              data-target={target.id}
              data-lit={target.lit ? 'yes' : 'no'}
              data-active={target.active ? 'yes' : 'no'}
              data-shape={target.shape}
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: `${(target.centre.x / ASPECT) * PERCENT}%`,
                top: `${target.centre.y * PERCENT}%`,
                width: `${(target.radius * 2 * PERCENT) / ASPECT}%`,
                height: `${target.radius * 2 * PERCENT}%`,
                transform: CENTRED,
                borderRadius: '50%',
                pointerEvents: 'none',
                ...markerStyleOf(target.shape, hasWhisperArt(target.shape)),
              }}
            />
          ),
        )}
        {props.camera ? null : rings.map((ring) => (
          <DwellRing key={ring.id} id={ring.id} centre={ring.centre} radius={ring.radius} progress={ring.progress} aspect={ASPECT} />
        ))}
        {props.camera ? <div ref={layerRef} className="garden-layer" /> : null}
        <div ref={wispRef} className="garden-layer garden-wisps" aria-hidden="true" />
      </PlayArea>
      {props.camera && trackingLost && !paused ? (
        <MarrowCopyProvider value={gardenMarrowCopy}>
          <TrackingLostOverlay
            onRecover={() => props.onRecover?.()}
            onTryWithout={() => props.onTryWithout?.()}
            onExit={leave}
          />
        </MarrowCopyProvider>
      ) : null}
      {paused ? (
        <PauseScreen
          settings={settings}
          onResume={resume}
          onContinueHelp={continueWithHelp}
          onRecalibrate={recalibrate}
          onRestart={restart}
          onExit={leave}
        />
      ) : null}
    </main>
  );
}
