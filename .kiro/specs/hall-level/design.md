# Design: hall-level

This design builds on garden-level (`.kiro/specs/garden-level/design.md`). It names that document's sections as "garden-level design X". Requirement numbers refer to `requirements.md` of this spec.

## 1. Architecture overview

### 1.1 Import rules

Unchanged from garden-level design 1.1:

- `packages/marrow/src/challenges` and `src/sim` import no React, DOM, PixiJS or MediaPipe code, and nothing from the app.
- `apps/garden-of-echoes/src/session` and the pure rules of each stage import no React, DOM or PixiJS code. They call no clock: time arrives as `dtMs`.
- Nothing in `packages/` names the hall, an echo, a candle or a door. The recall primitive speaks of "items", "sequence", "attempt" and "playback".

### 1.2 Files

New or changed files. Paths are relative to the repository root. "Changed" means the file exists today.

```
packages/marrow/src/challenges/
  recallTuning.ts            new   RECALL_TUNING, recallWindowsFor, validateRecallTuning
  sequenceRecall.ts          new   the pure reducer (section 2.2)
  sequenceRecall.test.ts     new   example tests
  sequenceRecall.properties.test.ts  new   fast-check tests (Req 4, 7)
  index.ts                   changed   exports the recall API
packages/marrow/src/sim/
  player.ts                  changed   chooseRecall: which item a synthetic player selects (section 2.3)
  invariants.ts              changed   the hall invariants (section 5)

apps/garden-of-echoes/src/
  session/stageOrder.ts      changed   ROUTE: the doorHall travel is gated; TITLE_OF loses whisper-hall (section 2.4)
  session/machine.ts         changed   phase AT_DOOR, event doorOpened, effect doorReached (section 2.4)
  session/stageDriver.ts     changed   stage kinds 'hall-door' and 'hall'; hall effects; PlaceholderStageId is only 'bloom'
  session/tuning.ts          changed   hallHeadScale (rule)
  session/startEntry.ts      changed   ?start=whisper-hall starts AT_DOOR
  stages/whisper-hall/
    content.json             changed   version 2: door, echoes, candles, rounds (section 4.1)
    content.ts               changed   validateWhisperHall, loadWhisperHall (own validator)
    rules.ts                 changed   door rule and hall rule (section 2.5); no placeholderRule
    tuning.ts                new       HALL_TUNING (section 2.6)
    backDoor.ts              new       door and doorway openness as pure functions of the session (section 2.7)
    content.test.ts, rules.test.ts, rules.properties.test.ts, backDoor.test.ts   changed or new
  stages/shared/placeholderContent.ts  changed   only bloom uses it
  audio/pentatonic.ts        changed   HALL_NOTES, noteHz takes any NoteName
  audio/tonePlayer.ts        changed   playFrequency(hz, tailMs?)
  audio/gardenAudio.ts       changed   playEcho(index): EchoCue
  scene/spriteSlot.ts        changed   twelve new sprite names (section 2.8)
  scene/hallLayers.ts        new       the hall layer table and the interaction layer
  scene/hallScene.ts         new       draws the hall: layers, echo objects, candles, doors
  copy/garden.ts             changed   five new keys, hall.target removed
  ui/GardenStage.tsx         changed   hall scene, hall effects to audio and scene, hall head scale
  dev/simulate/runSession.ts changed   door and hall steps (section 5)
tests/e2e/hall-level.spec.ts new
```

## 2. Module contracts

### 2.1 `marrow/challenges/recallTuning.ts`

```ts
export interface RecallTuning {
  readonly itemMs: number;          // 800 tune: one item of playback, light and note
  readonly itemGentleMs: number;    // 1000 tune
  readonly gapMs: number;           // 300 tune: silence between two items
  readonly gapGentleMs: number;     // 400 tune
  readonly leadInMs: number;        // 600 tune: before the first item, and after a mistake
  readonly leadInGentleMs: number;  // 800 tune
  readonly offerHelpAfterMistakes: number;   // 2 rule (Req 7.2)
  readonly helpStepAfterMistakes: number;    // 3 rule (Req 7.3)
  readonly minLength: number;       // 2 rule: a sequence is never shortened below this
}
export const RECALL_TUNING: Readonly<RecallTuning>;
export interface RecallWindows { itemMs; gapMs; leadInMs; offerAfter; helpAfter; minLength }
export function recallWindowsFor(motion: MotionLevel, t?: RecallTuning): RecallWindows;   // Reduced uses the Gentle values
export function validateRecallTuning(t: RecallTuning, uiMinLightEaseMs: number): string[];
```

`validateRecallTuning` checks that `itemMs` and `itemGentleMs` are at least twice `uiMinLightEaseMs` (one cue rises and falls eased, so it cannot strobe), that `gapMs` is not negative, that `offerHelp < helpStep`, and that `minLength >= 1`. Labels `tune` and `rule` follow the format that `tests/garden-tuning-labels.test.ts` checks.

### 2.2 `marrow/challenges/sequenceRecall.ts`

A reducer in the style of `stepAttention` (garden-level design 2.3).

```ts
export type RecallPhase = 'starting' | 'leadIn' | 'playback' | 'yourTurn' | 'finished';

export interface RecallState {
  readonly windows: RecallWindows;
  readonly sequence: readonly string[];  // the current sequence; it can be shortened once
  readonly fullLength: number;           // the length it started with
  readonly phase: RecallPhase;
  readonly elapsedMs: number;            // since the lead-in or the playback began
  readonly played: number;               // items of the playback already announced
  readonly entered: number;              // correct entries of this attempt, including `given`
  readonly given: number;                // leading items that help has provided (never decreases)
  readonly mistakes: number;             // mistakes on the current sequence since the last help step
  readonly shortened: boolean;
  readonly attempt: number;              // counts playbacks; the driver builds activation ids from it
  readonly hint: boolean;                // the retry after a mistake shows its hint
  readonly pendingHelp: boolean;         // "continue with help" arrived while input was closed
  readonly byHelp: boolean;              // a help step was used in this round
}
export type RecallInput =
  | { readonly kind: 'selected'; readonly itemId: string }
  | { readonly kind: 'replayRequested' }
  | { readonly kind: 'helpRequested' };
export type RecallEvent =
  | { readonly kind: 'playbackStarted'; readonly attempt: number; readonly hint: boolean }
  | { readonly kind: 'itemPlayed'; readonly index: number; readonly itemId: string }
  | { readonly kind: 'yourTurn'; readonly attempt: number }
  | { readonly kind: 'entered'; readonly index: number; readonly itemId: string }
  | { readonly kind: 'mistake'; readonly expected: string; readonly chosen: string; readonly count: number; readonly offerHelp: boolean }
  | { readonly kind: 'helpStep'; readonly how: 'revealed' | 'shortened'; readonly given: number; readonly length: number }
  | { readonly kind: 'roundCompleted'; readonly byHelp: boolean };

export function createRecall(windows: RecallWindows, sequence: readonly string[]): RecallState;
export function stepRecall(state: RecallState, input: RecallInput | null, dtMs: number): { state: RecallState; events: readonly RecallEvent[] };
export function isInputOpen(state: RecallState): boolean;   // phase === 'yourTurn'
```

**Time model.** One step does these things in order.

1. The clock advances by `dtMs`. A negative or non-finite `dtMs` counts as 0.
2. The schedule runs. `starting` lasts one step and moves to `leadIn`, emitting `playbackStarted`. After `leadInMs`, the phase is `playback`. Item `i` is announced (`itemPlayed`) at `i * (itemMs + gapMs)` after the playback began. When the last item has lasted `itemMs`, the phase becomes `yourTurn`, `yourTurn` is emitted, and the step ends. A large `dtMs` emits every crossed event, in order.
3. The input is judged at the clock time after step 1, and only if the phase is `yourTurn`. Rules per input:
   - `selected` with the expected item (`sequence[entered]`): `entered + 1` and `entered` emitted. When `entered` equals the length, the round is complete (`roundCompleted`, phase `finished`).
   - `selected` with any other id: a mistake (Req 4.8). `mistakes + 1`, `mistake` emitted with `offerHelp = mistakes >= offerAfter`. When `mistakes >= helpAfter`, a help step runs (below). The phase becomes `leadIn` with `hint = true`, and `attempt + 1`. `entered` restarts at `given`.
   - `replayRequested`: the phase becomes `leadIn` with `hint = false`, `attempt + 1`, `entered = given`. No mistake is counted (Req 7.7).
   - `helpRequested`: a help step runs, then the same restart as a replay.
4. An input that arrives while the phase is not `yourTurn` is ignored, with one exception: `helpRequested` sets `pendingHelp`. When `yourTurn` is emitted and `pendingHelp` is set, the help step runs at once and the phase restarts (the player hears the helped playback). The primitive never accepts `selected` or `replayRequested` outside `yourTurn` (Req 4.5). A dwell that is already held when input opens does not count: the driver gives each attempt its own activation id and gates held pointers (section 2.5), as garden-level does for lanterns (Req 4.6).

**Help step.**

```
if (!shortened && sequence.length - 1 >= minLength) {
  sequence = sequence.slice(0, -1); shortened = true; given = min(given, sequence.length); how = 'shortened'
} else {
  given = min(sequence.length, max(given, entered) + 1); how = 'revealed'
}
mistakes = 0; byHelp = true
```

A help step that makes `given` equal to the length completes the round after its playback: `roundCompleted` is emitted when `yourTurn` would open (`byHelp: true`). The rule uses no round number: a sequence of length 2 cannot shorten under `minLength = 2`, so round 1 reveals, and a sequence of length 3 shortens once and then reveals (Req 7.3).

**Bound.** Each help step either shortens once or raises `given` by at least 1, and `given <= length`. Each help step needs at most `helpAfter` mistakes. So a round of initial length `L` ends after at most `helpAfter * (L + 1)` mistakes (for `L = 3` the bound is 12 mistakes. The adversarial profile needs 9: 3 to shorten, 3 to reveal the first item, 3 to reveal the second. For `L = 2` the bound is 9 and the adversarial profile needs 6). The property test asserts this bound (Req 7.6).

**Must not:** read the environment, call the help policy, hold a timer, or read an item's content.

### 2.3 `marrow/sim`: the synthetic player for recall

```ts
// player.ts
export function chooseRecall(profile: SimProfile, rng: Rng, expected: string, items: readonly string[]): { itemId: string; rng: Rng };
```

It selects `expected` with probability `1 - profile.wrongAnswerRate` and otherwise a different item of `items`, with the generator of garden-level (`nextUnit`). The rates are those of garden-level Requirement 19.6, so no new profile table exists. The adversarial profile (1.0) always selects a wrong item.

### 2.4 Session machine: the door stop

**Problem.** In garden-level, the route has two travels in a row, `journeyB` and `doorHall`. The machine starts the door travel the moment journey B arrives (`advanceTravel`), with "no stop and no target". Requirement 1 needs a stop in front of the door with one target.

**Options considered.**

- *A. A sub-step inside the `whisper-hall` stage.* The stage would start at the door and run the door travel itself. Rejected: the stage would need a second `TravelState` beside the machine's, and `targetsActive` and the title would then depend on a travel the machine does not own. It breaks "one travel engine, one owner".
- *B. A fifth stage id.* Rejected: Requirement 11.3 keeps the four stage ids, and the id appears in code, content, URLs and tests.
- *C. A gated travel in the route, with one new phase (chosen).* The machine stays ignorant of the content. It learns only that a travel can wait for an event.

**Change.**

```ts
// stageOrder.ts
export type RouteStep =
  | { readonly kind: 'stage'; readonly stage: StageId }
  | { readonly kind: 'travel'; readonly journey: JourneyId; readonly gated?: true };
// ROUTE: the doorHall step becomes { kind: 'travel', journey: 'doorHall', gated: true }

// machine.ts
export type Phase = 'SETUP' | 'CALIBRATING' | 'ENTERING' | 'PLAYING' | 'CELEBRATING' | 'TRAVELLING' | 'AT_DOOR' | 'BLOOM' | 'SAVED';
export type SessionEvent = ... | { readonly kind: 'doorOpened' };
export type SessionEffect = ... | { readonly kind: 'doorReached' };
```

Rules (added to garden-level design 2.6):

- When a travel arrives and the next route step is a travel with `gated`, the machine moves to `AT_DOOR`: `stage` null, `step` the index of the gated travel, `travel` the arrived travel. It emits `doorReached`. Without `gated` it starts the next travel at once, as today.
- `doorOpened` is accepted only in `AT_DOOR`, with no suspension flag. Otherwise it is refused: `phase` for another phase, `suspended` under a flag. Accepted, it starts the gated travel, moves to `TRAVELLING`, and emits `travelStarted` and `titleShown` for `hall` in the same step (Req 2.4: the title fades in when the door has opened). It makes a transition, so it adds no time.
- `AT_DOOR` adds no time, and no timer runs in it. A pause or a hold changes nothing.
- `targetsActive` is true in `AT_DOOR` (the travel has arrived), as in `PLAYING`.
- `stageCompleted` is refused in `AT_DOOR` (`phase`). No stage completes there, and `done` is unchanged (Req 1.5).
- `startAt` with `whisper-hall` begins in `AT_DOOR`: `step` is the gated travel, `travel` is null, and the view distance is the `to` of `journeyB` (the `from` of the gated travel). `doorReached` is emitted. `?start=lantern-glade`, `whisper-glade` and `bloom` are unchanged (Req 13.1).
- `TITLE_OF` loses `whisper-hall`. The hall title now comes from `doorOpened`, and `activation()` stops adding it for the hall. Lantern keeps its entry title.
- The stage activation of `whisper-hall` after the door travel arrives is unchanged: `PLAYING` with `stageActivated`.

**Why the single-transition rule still holds.** `doorOpened` is a travel transition, not a stage completion. The stage `whisper-hall` still completes through `stageCompleted` exactly once, in `PLAYING`. The property test of garden-level (`machine.properties.test.ts`) gains `AT_DOOR` and `doorOpened` in its event alphabet and asserts: no `stageCompleted` is accepted in `AT_DOOR`; `doorOpened` is accepted at most once per session run; no event is accepted under a flag.

**Back door.** The route already has `doorGarden` after the stage, and `CELEBRATING` lasts `rewardToTravelMs` before it. The back door opens on its own during `CELEBRATING` and the travel (Req 10.1): the leaf and the doorway are drawn from the session (section 2.7). The machine needs no change.

### 2.5 Hall stage rules (`stages/whisper-hall/rules.ts`)

```ts
// the door target (Req 1)
export interface DoorState { readonly targetId: 'hall-door'; readonly done: boolean }
export function createDoor(): DoorState;
export function stepDoor(state: DoorState, selectedTargetIds: readonly string[]): { state: DoorState; opened: boolean };

// the Echo challenge (Req 4 to 9)
export interface HallState {
  readonly rounds: number;                 // 2
  readonly round: number;                  // 0 or 1: the round in progress
  readonly recall: RecallState | null;     // null during the celebration between rounds
  readonly litCandles: number;             // 0 to 6, never decreases (Req 8.5)
  readonly warmth: number;                 // 0 to 1, in steps of 1 / rounds, never decreases
  readonly celebrateMs: number;            // session time left in a celebration, 0 when none
  readonly done: boolean;
  readonly rng: Rng;
}
export function startHall(content: HallContent, rng: Rng, motion: MotionLevel): HallState;
export function stepHall(
  state: HallState,
  input: { selected: readonly string[]; replay: boolean; help: boolean },
  dtMs: number,
): { state: HallState; events: readonly HallEvent[]; completed: boolean };
export function echoTargetIds(content: HallContent): readonly string[];   // 'echo-0'..'echo-2'
export const REPLAY_TARGET_ID = 'replay';
export function hallLineKey(state: HallState): string | null;             // 'hall.watch', 'hall.yourTurn', 'hall.mistake' or null
```

`HallEvent` is a `RecallEvent` plus `{ kind: 'candlesLit'; count: number; total: number }`, `{ kind: 'roomWarmed'; warmth: number }` and `{ kind: 'roundStarted'; round: number; sequence: readonly string[] }`.

**Round flow.**

1. `startHall` draws the round 1 sequence: the item ids shuffled with the seeded generator (`shuffle` of `marrow/challenges`), the first `rounds[0]` of them. The items are distinct (Req 6.2). It creates the recall state with `recallWindowsFor(motion)`.
2. `stepHall` maps `selected` target ids to recall input: an id of an echo object becomes `{ kind: 'selected', itemId }` (the item id is the object's stem), `replay: true` becomes `replayRequested`, `help: true` becomes `helpRequested`. Only the first selection of a frame is used (a second selection in one frame is dropped). It runs `stepRecall`.
3. On `roundCompleted`: `litCandles += candlesPerRound`, `warmth = (round + 1) / rounds`, events `candlesLit` and `roomWarmed`, and `celebrateMs = HALL_TUNING.celebrateMs`. `recall` becomes null. Mistakes, replays and help steps touch neither `litCandles` nor `warmth`, so they cannot decrease (Req 8.5).
4. During the celebration `stepHall` counts `celebrateMs` down by `dtMs`. At zero: after round 1 it draws the round 2 sequence (length 3) and creates a new recall state, emits `roundStarted`; after round 2 it sets `done` and returns `completed: true` once.
5. `completed` is returned exactly once. The driver sends one `stageCompleted` (Req 6.6).

`rules.ts` no longer exports `createPlaceholder`, `stepPlaceholder`, `targetIdOf` or `PlaceholderState` (Req 11.1). `stages/shared/placeholderRule.ts` stays for Bloom.

**Driver integration (`stageDriver.ts`).**

```ts
export type ActiveStage = ... existing kinds ...
  | { readonly kind: 'hall-door'; readonly id: 'whisper-hall'; readonly rule: DoorState; readonly copy: string; readonly round: number }
  | { readonly kind: 'hall'; readonly id: 'whisper-hall'; readonly rule: HallState; readonly roles: HallRoles; readonly round: number };
export interface HallRoles { readonly echoes: readonly WorldPoint[]; readonly replay: WorldPoint }   // by identity, from one placement
export type PlaceholderStageId = 'bloom';
export interface GardenContent { lantern; whisper; hall: WhisperHallContent; placeholders: Record<PlaceholderStageId, PlaceholderContent> }
```

- **Door.** On `doorReached` the driver places the arch slot (`content.arch`) through `placeOn(env, state, [point], 1, layerOf(slot))`. `none` gives `noSlot`. A completed dwell on the arch runs `stepDoor`, which returns `archDone`; the driver then places the handle slot (`content.door`) as a new placement with its own line (`doorStepOf`). The target is active while `targetsActive` and the rule is not done. A completed dwell on the handle runs `stepDoor`; when `opened`, the driver sends `doorOpened` to `stepSession` (the same pattern as `complete()`), and the session refuses it under a flag. No time or selection reaches the door rule under a flag (Req 1.5, garden-level 1.4).
- **Hall placement.** On `stageActivated` for `whisper-hall` the driver places four points at once from the authored `echoes.slots` (at least 6 candidates) with `placeOn(env, state, points, 4)`. `placed.kind` other than `simultaneous` gives `noSlot` (Req 5.3). The chosen points are mapped back by identity. The roles are assigned by the authored index of the chosen slots: the three lowest indexes are the echo objects `echo-0` to `echo-2`, and the highest is the replay target. Authored slots are spaced more than `2r + m` apart (content test), so the four points are distinct for every reach. This is the only read of the help levels for the stage (Req 5.5). It runs once, so the points stay constant through both rounds (Req 5.4).
- **Active ids.** In the hall: while `recall` is non-null and its phase is `yourTurn`, the three echo ids and the replay id are active; otherwise none. All four targets are drawn all the time.
- **Activation ids.** `activationOf` for the hall is `${id}@${round}:${recall.attempt}`. Each attempt is a new period in which a target can be selected (garden-level Req 17.13).
- **Gate.** When `yourTurn` is emitted, a valid pointer already inside the circle of a target makes that target inactive until the pointer leaves it, as `lanternGate` does for a reused lantern point (Req 4.6). The latch is `hallGate: ReadonlySet<string>` in `GardenState`, cleared per id when no valid pointer is inside its circle.
- **Help.** The help policy receives the events as in the whisper stage: `roundStarted` for each recall attempt, `mistake` as difficulty, `stepCompleted` for each `entered`, `roundEnded` at `roundCompleted`. `playbackActive` is true from `playbackStarted` to `yourTurn`. "Continue with help" from the frame (`helpRequested`) goes to `stepHall` as `help: true`. The level snapshot is not read again (Req 5.5).
- **Instruction line.** `instructionKeyOf` for `hall-door` is `hall.door`; for `hall` it is `hallLineKey`. A requested replay shows `hall.watch` again. A mistake shows `hall.mistake` during the retry's lead-in and playback, then `hall.yourTurn`.
- **Effects.** New `GardenEffect` kinds: `{ kind: 'echoCue'; index: number; source: 'playback' | 'entry' }` for each `itemPlayed` and each `entered` (for a revealed step too), `{ kind: 'candlesLit'; count: number; total: number }`, `{ kind: 'roomWarmed'; warmth: number }`, and `{ kind: 'recall'; event: RecallEvent }` (as `attention`).

### 2.6 Candles and warmth (`stages/whisper-hall/tuning.ts`)

```ts
export interface HallTuning {
  readonly celebrateMs: number;      // 1400 tune: after a round, long enough for the candles to ease in
  readonly candleEaseMs: number;     // 600 tune: one candle lights over this (at least uiMinLightEaseMs)
  readonly warmthEaseMs: number;     // 1000 tune: the room's colour moves over this
  readonly echoTailMs: number;       // 900 tune: the extra release of a hall note (section 2.8)
  readonly hallHeadScale: number;    // 0.6 rule: steering 8, hall head offsets x0.6 (Req 3.2)
}
```

`validateHallTuning` checks that `candleEaseMs` and `warmthEaseMs` are at least `uiMinLightEaseMs` and that `celebrateMs >= candleEaseMs`. The hall head scale multiplies the forest scale: `scaledHead(offset, headScaleOf(motion) * hallScale)` in `GardenStage.tsx`, for the stages `whisper-hall` and the door stop. The value is a rule, changed only with the owner's approval.

The scene reads `litCandles` and `warmth` from the state. A candle's light is eased toward its target (lit or unlit) with `candleEaseMs`, and a lit candle flickers with the existing `scene/flicker.ts` (at most 15%, cycles of 1.5 s or longer, steady in Reduced). Warmth is eased with `warmthEaseMs`. Because the targets only rise, the drawn values never fall below an earlier value except for float noise, and the property test checks the state, not the drawing.

### 2.7 Doors (`stages/whisper-hall/backDoor.ts`)

```ts
export interface DoorView { readonly leaf: number; readonly glow: number }   // 0 closed or dim, 1 open or bright
export function entranceDoorView(session: SessionState, motion: MotionLevel): DoorView;
export function backDoorView(session: SessionState, motion: MotionLevel): DoorView;
```

Both are pure functions of the session.

- `entranceDoorView`: closed in `AT_DOOR`; during the `doorHall` travel the leaf follows the travel's eased progress; open after arrival.
- `backDoorView`: closed with a cool glow in the doorway until the hall stage is in `done` (Req 3.3). In `CELEBRATING` after `whisper-hall`, `leaf` rises with `1 - timerMs / rewardToTravelMs`, eased, and `glow` rises with it. In `TRAVELLING` on `doorGarden` it is 1. Req 10.1: no selection is involved.
- In Reduced motion the leaf is closed until the reward starts and then open at once, and only `glow` rises over the same time, so the doorway brightens without leaf movement (Req 2.3, 10.3). The cross-fade itself belongs to the travel engine.
- In front of the hall there are two steps (owner's request, 2026-12-04). First the stone arch among the far trees: one target at its centre, drawn as the echo orb, and no house or door in the picture. When it is selected, `hallDecorOf` draws the house (`hall-exterior`, a DOM element) at the arch, 8% of the width (half its width among the far trees) with its foot on the arch's foot, and the owner's door over the house's own door, sized so the leaf's opening covers it. `entranceGeometry(aspect)` in `ui/hallDecor.ts` computes the house box, the door box and the handle from the measured files. The handle target has a glowing ring drawn over the door, since the canvas draws its disc under the DOM elements. The door then opens and closes as before.
- From `AT_DOOR` until the hall, the backdrop is `door`: the Whisper Glade bands without layer 3 (the ground with its path, and the stones and mushrooms) and without the hall among the far trees, with the sky, hills, far trees and fog zoomed from the top centre by `DOOR_ZOOM` (1 / 0.86), so no empty strip is left under the fog (owner's requests, 2026-12-03 and 2026-12-04). `backdropOf` latches it like the others.

### 2.8 Audio and sprite slots

```ts
// pentatonic.ts
export type NoteName = 'C4' | 'D4' | 'E4' | 'G4' | 'A4' | 'C5' | 'E5' | ...;   // the C major pentatonic scale, two octaves
export const LANTERN_NOTES = ['C4', 'D4', 'E4', 'G4'] as const;
export const HALL_NOTES = ['A4', 'C5', 'E5'] as const;                          // one per echo object, distinct (Req 9.1)
export function noteHz(name: NoteName): number;

// tonePlayer.ts
playFrequency(hz: number, tailMs?: number): void;   // tailMs lengthens the release; 0 or omitted keeps today's sound

// gardenAudio.ts
export interface EchoCue { readonly echo: number }
playEcho(index: number): EchoCue;                    // HALL_NOTES[index] with HALL_TUNING.echoTailMs
```

`playEcho` is silent before `start()` and when muted, exactly like `playNote`, and it still returns the cue, so the screen shows it whatever the audio does (Req 9.4, 9.5). The tail is one longer release of the same oscillator, with no convolution and no audio file (Req 9.2). The playground tones and their tests are unchanged, because `tailMs` defaults to 0.

`SpriteName` gains: `echo-orb`, `echo-swirl`, `candle-unlit`, `candle-lit`, `hall-wall`, `hall-columns`, `hall-furniture`, `hall-arch`, `hall-drape-left`, `hall-drape-right`, `hall-backdoor-frame`, `hall-backdoor-leaf`. The registry returns plain geometric placeholders now (Req 15.6). The three **shape marks** are not sprites: they are drawn in code as `ShapeSpec` over the orb (a ring, a diamond, a triangle) and stay in code after the art arrives, because they are the non-colour signal of Req 9.3. A mark lights with the note's glow (an eased rise and fall inside one item of playback).

### 2.9 Scene (`scene/hallLayers.ts`, `scene/hallScene.ts`)

`hallLayers.ts` is a layer table like `forestLayers.ts`: back wall (far), furniture and columns (mid), the interaction layer, foreground arch and drapes, haze. The interaction layer has `factor: TUNING.interactionFactor`, because `placeRound` throws on any other factor. The hall head scale of section 2.6 reduces the head offset before it reaches every layer, so the walls feel close without a second factor table.

`hallScene.ts` mirrors `sceneSetup.ts` for the forest: it builds the layers, the back door frame and leaf, six candle sprites in their fixed slots, and the targets. The scene mapping of `sceneSetup.ts` line 63 (`whisper-hall` uses the `whisper` set) is replaced: the door stop uses the exterior door scene and the hall stage uses the hall scene. Candle slots are on the mid layer and never overlap an echo slot (content test, Req 3.4). Every layer is drawn with overscan. No file is created: every sprite comes from the slot registry.

### 2.10 Copy

```
hall.door       Hold your light on the door.
hall.watch      Watch.
hall.yourTurn   Your turn.
hall.replay     Listen again.        (the replay target's accessible name)
hall.mistake    Let's listen again.
```

`hall.target` is removed from `copy/garden.ts` and from `gardenMarrowCopy` if present. `copy.test.ts` already checks the banned words and the eight-word limit for every key (Req 12).

## 3. Data flow in one frame

Garden-level design 3 applies. These steps change.

- **Step 4 (view).** The head offset is multiplied by `hallHeadScale` in the door stop and in the hall.
- **Step 5 (placement).** Runs on `doorReached` (one point) and on `stageActivated` for the hall (four points). `[HELP READ]` happens in these two calls and in no other.
- **Step 6 (targets).** Active in `AT_DOOR` (door) and in the hall's `yourTurn` (three echoes and the replay target).
- **Step 7 (dwell).** The gate of section 2.5 removes a held pointer from a target at the moment input opens.
- **Step 8 (stage rules).** `stepDoor` or `stepHall`, with the recall events turned into help events.
- **Step 9 (session).** `doorOpened` after a completed door dwell, and `stageCompleted` once after round 2.
- **Step 10 (view).** React shows the one instruction line. Pixi draws the echo cues, the candles and the doors from the effects and the state. Audio plays the echo notes from `echoCue` effects.

## 4. Content

### 4.1 `stages/whisper-hall/content.json` (version 2)

```json
{
  "version": 2,
  "id": "whisper-hall",
  "door": { "slot": { "x": 1.0, "y": 0.45, "depth": 29, "anchor": 16 }, "copy": "hall.door" },
  "echoes": {
    "objects": [
      { "stem": "echo-0", "note": "A4", "mark": "ring" },
      { "stem": "echo-1", "note": "C5", "mark": "diamond" },
      { "stem": "echo-2", "note": "E5", "mark": "triangle" }
    ],
    "slots": [
      { "x": 0.6, "y": 0.4, "depth": 29, "anchor": 17 },
      { "x": 0.9, "y": 0.4, "depth": 29, "anchor": 17 },
      { "x": 1.2, "y": 0.4, "depth": 29, "anchor": 17 },
      { "x": 1.5, "y": 0.4, "depth": 29, "anchor": 17 },
      { "x": 0.75, "y": 0.55, "depth": 29, "anchor": 17 },
      { "x": 1.35, "y": 0.55, "depth": 29, "anchor": 17 }
    ]
  },
  "rounds": [2, 3],
  "candles": {
    "perRound": 3,
    "slots": [ { "x": 0.2, "y": 0.5, "depth": 33, "anchor": 17 }, "... six in all" ]
  },
  "copy": { "watch": "hall.watch", "yourTurn": "hall.yourTurn", "mistake": "hall.mistake", "replay": "hall.replay" }
}
```

The numbers are starting values, set by eye in the tasks as for the other stages (garden-level design 4.1: central band, above the resting band, spacing above `2r + m`). Every slot is anchored so its depth scale is 1 at the travel where it first shows: 16 for the door (journey B's end), 17 for everything inside (the door travel's end).

### 4.2 Validation (`content.ts`)

`validateWhisperHall(json): ContentResult<WhisperHallContent>` never throws, and `loadWhisperHall` throws once at startup with every issue (garden-level design 4.2). It checks:

- `version === 2`, `id === 'whisper-hall'`.
- Exactly three echo objects, with distinct stems, distinct notes (each a known pentatonic `NoteName`) and distinct marks from `ring`, `diamond`, `triangle`.
- `rounds` is `[2, 3]` in length and count, every length at least `minLength` and at most the number of objects (distinct items), and `candles.slots.length === rounds.length * candles.perRound` (Req 8.1).
- Every slot has finite numbers. `echoes.slots` has at least six entries (more than the four targets, Req 5.2), spaced more than `2r + m` apart. No candle slot lies inside the circle of an echo slot (Req 3.4).
- Every copy key exists in `GARDEN_COPY`.
- Depth scaling passes `checkDepthScaling` against the hall layer table, and the door slot against the forest table at travel 16.

### 4.3 Contract test

`content.test.ts` uses `stages/shared/contract.ts` with `placeholderMutations` replaced by hall mutations: missing id, wrong version, two objects with one note, a mark that is not known, `rounds` that is not `[2, 3]`, candle count that does not match, a non-finite coordinate, too few slots, a copy key that is not in `GARDEN_COPY`. Case 4 (the stage rule reaches completed) runs `stepHall` with seed 42 and a perfect player to `completed`.

## 5. Simulator

`runSession` gains two steps, with the real `stepGarden`, as in garden-level design 5.2.

1. **Door.** On `AT_DOOR`, dwell on the arch target and then on the handle target through `framesFor` (two placements). The run asserts that the door target is not active before the travel of journey B has stopped.
2. **Hall.** For each attempt the synthetic player waits for `yourTurn`, then for each expected item calls `chooseRecall` and dwells on the chosen target's circle. After a mistake it lets the playback run. With the replay target it dwells at the profile's replay rate only when asked: the simulator does not request a replay except in one probe per run, which checks that no mistake is counted. The adversarial profile always selects a wrong item and finishes through help steps.
3. A probe sends a selection during playback (a frame with a pointer on an echo object while `phase` is `playback`, though no dwell can complete since no target is active), so the invariant can fail.

**Invariants added to `checkInvariant`:**

- No selection is accepted during playback: no `entered` or `mistake` event while the phase is not `yourTurn`.
- `litCandles` and `warmth` never decrease between two steps.
- The four hall world points keep the same values from placement to completion.
- No echo or replay target is active before travel has stopped, and the door target is inactive before journey B has stopped.
- The recall bound of section 2.2 holds.
- Exactly one `stageCompleted` is accepted for the hall, and none in `AT_DOOR`.

`npm run simulate` output and exit codes are unchanged (garden-level design 5.4). `?start=whisper-hall` uses `startAt`, which begins `AT_DOOR` with the whole-frame reach (Req 13.1).

## 6. Traceability

| Requirement | Module | Test |
|---|---|---|
| 1 Hall door target | `machine.ts` (AT_DOOR, `doorOpened`), `rules.ts` (`stepDoor`), `stageDriver.ts` | `machine.test.ts` (extended), `machine.properties.test.ts` (extended), `rules.test.ts` |
| 2 Hall threshold | `machine.ts` (`titleShown` on `doorOpened`), `backDoor.ts`, travel engine of world-view | `machine.test.ts`, `backDoor.test.ts`, `journeys.test.ts` (extended) |
| 3 Interior scene | `hallLayers.ts`, `hallScene.ts`, `tuning.ts` (`hallHeadScale`) | `hallLayers.test.ts` (layer table, overscan, no candle on an echo slot), `content.test.ts` |
| 4 Recall primitive | `sequenceRecall.ts`, `recallTuning.ts` | `sequenceRecall.test.ts`, `sequenceRecall.properties.test.ts`, a grep test for timing literals |
| 5 Echo objects and placement | `stageDriver.ts` (`activate`, roles, gate), `placeRound.ts` | `stageDriver.test.ts` (extended), `hall.placement.properties.test.ts` |
| 6 Two rounds | `rules.ts` (`startHall`, `stepHall`) | `rules.test.ts`, `rules.properties.test.ts` |
| 7 Mistakes, replay, help | `sequenceRecall.ts` (help step), `stageDriver.ts` (help events) | `sequenceRecall.properties.test.ts` (adversarial bound, replay adds no mistake) |
| 8 Candles and warmth | `rules.ts`, `tuning.ts`, `hallScene.ts`, `flicker.ts` | `rules.properties.test.ts` (monotone), `flicker.test.ts` (existing) |
| 9 Notes and cues | `pentatonic.ts`, `tonePlayer.ts`, `gardenAudio.ts`, shape marks in `hallScene.ts` | `gardenAudio.test.ts` (extended), `tonePlayer.test.ts` (extended), `content.test.ts` (distinct notes and marks) |
| 10 Garden threshold | `backDoor.ts`, existing `doorGarden` route step | `backDoor.test.ts`, `machine.test.ts` |
| 11 Placeholder replaced | `content.json`, `content.ts`, `rules.ts`, `stageDriver.ts`, `copy/garden.ts` | `content.test.ts`, `rules.test.ts`, `journeys.test.ts`, `stageOrder.test.ts`, `copy.test.ts` (a test that `hall.target` is gone) |
| 12 Copy | `copy/garden.ts` | `copy.test.ts` |
| 13 Simulator, shortcut | `runSession.ts`, `startEntry.ts`, `marrow/sim` | `npm run simulate`, `startEntry.test.ts`, `tests/e2e/hall-level.spec.ts` |
| 14 Motion, privacy, accessibility | `GardenStage.tsx`, existing CSP and touch tests | existing tests plus keyboard cases in `controls.test.tsx` |
| 15 Architecture | import rules of section 1.1 | existing lint and import tests |

## 7. Decisions and gaps

### 7.1 Decisions

1. **Gated travel with the `AT_DOOR` phase** (section 2.4). It keeps one travel owner and the four stage ids, at the cost of one phase, one event and one effect in the machine. This answers the gap of the requirements (Req 11.4).
2. **No light pattern per echo object** (Requirement 9.3, revised in this design). An item lasts 0.8 s and every light change is eased over at least 300 ms, so two pulses do not fit. Position, the shape mark and the note tell the objects apart.
3. **Distinct sequence items, roles by authored order.** The echo objects take the three lowest authored indexes of the chosen slots and the replay target the highest. The reach decides which slots are chosen, and the roles stay deterministic.
4. **Help gives items, it does not skip rounds.** `given` leading items are pre-entered at every retry, so help always ends in a finished round, and a round never fails.
5. **Hall head scale is a `rule` value.** 0.6 comes from steering 8 and changes only with the owner's approval.
6. **The door target has its own tiny rule** instead of reusing the placeholder rule, because Requirement 11.1 removes the placeholder use from the hall. `placeholderRule` stays for Bloom.

### 7.2 Gap list

Listed, not patched.

1. **Held pointer when input opens.** `marrow-input` has no public call that says "a pointer already inside a target at activation must leave first". The app builds the gate itself (section 2.5), as it did for lanterns (garden-level commit A). A public-API fix belongs in marrow-input, in a later change the owner approves.
2. **View distance in `AT_DOOR` after `startAt`.** `viewOf(session)` today derives the travel distance from `state.travel`, which is null after `startAt`. The design requires it to return the `from` of the gated travel (16) in `AT_DOOR` with no travel. The task adds a test for it. It is a change inside the app (`session/`), not in `world-view`.

## 8. Handoff to the art pass

The files of `art-and-motion.md` for this level are `hall-wall`, `hall-columns`, `hall-furniture`, `hall-arch`, `hall-drape-left`, `hall-drape-right`, `hall-backdoor-frame`, `hall-backdoor-leaf`, `candle-unlit`, `candle-lit`, `echo-orb`, `echo-swirl`. Each is requested through the sprite-slot registry by that name, so an owner file replaces a placeholder by changing the registry source only (Req 15.6). The exterior door frame and leaf (`hall-door-frame`, `hall-door-leaf`) are already slots from garden-level. The three shape marks stay in code.
