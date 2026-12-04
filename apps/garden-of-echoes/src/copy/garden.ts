// The garden's player-facing text (garden-level design 2.11; requirements 14.1 to 14.4). Every line here is the draft
// text of the Requirement 14 table, exactly as written there. The keys are the table's keys. The text is final only
// after the owner approves it. Strings only, no logic, except the two helpers that read the keys.

export const GARDEN_COPY = {
  home: {
    start: 'Start',
    noCamera: 'Try without camera',
    how: 'Hold still on a target to choose it.',
    // The saved garden on Home (bloom-garden design section 9).
    visit: 'Visit my garden',
    newJourney: 'Start a new journey',
    preview: 'Your saved garden',
  },
  camera: { why: 'The camera follows your hands and head. Video stays on this device and is never recorded or sent anywhere.' },
  label: { simulated: 'Simulated input' },
  calibrate: { edge: "Reach ends where the camera's view ends." },
  hint: { light: 'More light, face the window.' },
  tracking: { step: 'Step back into view' },
  lantern: { first: 'Hold your light on the lantern.', next: 'Light the next lantern.' },
  path: { choose: 'Follow the fireflies or the candles.' },
  whisper: {
    select: { blueDrop: 'Reach for the blue drop.', goldLeaf: 'Reach for the gold leaf.' },
    pass: { blueDrop: 'Let the blue drop pass.', goldLeaf: 'Let the gold leaf pass.' },
    demo: 'Watch. Now reach for the gold leaf.',
  },
  mistake: {
    select: { blueDrop: "Let's watch again. Reach for the blue drop.", goldLeaf: "Let's watch again. Reach for the gold leaf." },
    pass: { blueDrop: "Let's watch again. Let the blue drop pass.", goldLeaf: "Let's watch again. Let the gold leaf pass." },
  },
  help: { offer: 'Want a hint?', continue: 'Continue with help' },
  hall: {
    arch: 'Hold your light on the stone arch.',
    door: 'Hold your light on the door handle.',
    watch: 'Watch.',
    yourTurn: 'Your turn.',
    replay: 'Listen again.',
    mistake: "Let's listen again.",
    // The accessible names of the keyboard buttons (hall-level Req 14.3). They name the objects by their fixed place, never by the
    // sequence, so a name gives nothing away.
    keys: 'Hall targets',
    keyArch: 'The arch',
    keyDoor: 'The handle',
    keyEchoFirst: 'First echo',
    keyEchoSecond: 'Second echo',
    keyEchoThird: 'Third echo',
  },
  // Bloom (bloom-garden design section 9). The storage line is the steering text, word for word.
  bloom: {
    idle: 'Hold your light on the quill.',
    drawing: 'Draw in the glowing ground.',
    full: 'Your garden is full of flowers.',
    confirm: 'Clear the whole garden?',
    saved: 'Your garden is saved.',
    unavailable: "Your garden couldn't be saved on this browser. It stays here until you leave.",
    keyDraw: 'Draw',
    keyStop: 'Stop',
    keyUndo: 'Undo',
    keyReset: 'Start over',
    keySave: 'Save my garden',
    keyKeep: 'Keep it',
    keyClear: 'Clear it',
    keyLine: 'Draw a line',
    keys: 'Garden controls',
  },
  title: { lantern: 'Lantern Garden', hall: 'Whisper Hall' },
  pause: {
    resume: 'Resume',
    recalibrate: 'Recalibrate',
    motion: 'Motion',
    sound: 'Sound',
    help: 'Continue with help',
    restart: 'Restart',
    exit: 'Exit',
  },
} as const;

/**
 * The full-screen button of Home and Pause. It is not a row of the Requirement 14 table, so it lives outside GARDEN_COPY;
 * copy.test.ts holds it to the same banned-word and length rules.
 */
export const SCREEN_COPY = {
  full: 'Full screen',
  exitFull: 'Exit full screen',
  music: 'Music',
} as const;

/**
 * The lines of Home as a landing page (art-and-theme Req 5.9). They are not rows of the Requirement 14 table, so they live
 * outside GARDEN_COPY; copy.test.ts holds them to the same banned-word and length rules.
 */
export const LANDING_COPY = {
  ticker: {
    camera: 'A camera game you play with your hands',
    garden: 'Grow a garden that stays',
    privacy: 'Video never leaves your device',
  },
  tagline: 'A hand-tracking garden for the browser',
  journey: 'Two levels and a garden of your own',
  eyebrow: 'Play now, free',
  headline: 'Light the lanterns with your hands.',
  pitch: 'Wake the lanterns, follow the whispers, grow flowers.',
  teaser: 'The Lantern Glade at night, three lanterns waiting',
  how: {
    title: 'How to play',
    raiseTitle: 'Raise a hand',
    raise: 'Your hand becomes a small light.',
    holdTitle: 'Hold still to choose',
    hold: 'Hold your light until the ring fills.',
    leanTitle: 'Lean to look around',
    lean: 'The garden moves with your head.',
    noCamera: 'No camera? Play with the mouse or touch.',
  },
  footer: {
    made: 'Made for Kiroween 2026',
    source: 'Source on GitHub',
  },
} as const;

/** The source of the game, linked from the Home footer. */
export const SOURCE_URL = 'https://github.com/StavrosKa/marrow-garden-of-echoes';

/** A dotted path to a string of GARDEN_COPY, such as "whisper.select.blueDrop". */
export type GardenCopyKey = Paths<typeof GARDEN_COPY>;

type Paths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Paths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/** The dotted paths of every string of a copy object. */
function pathsOf(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => pathsOf(child, prefix === '' ? key : `${prefix}.${key}`));
}

const KEYS: ReadonlySet<string> = new Set(pathsOf(GARDEN_COPY));

/** True when `key` is a dotted path of GARDEN_COPY. */
export function hasCopyKey(key: string): boolean {
  return KEYS.has(key);
}
