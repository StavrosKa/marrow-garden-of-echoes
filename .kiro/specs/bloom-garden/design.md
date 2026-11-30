# Design: bloom-garden

> Written with Claude Code (Opus 5.5), not Kiro (see `requirements.md`). Requirement numbers refer to `requirements.md`.

## 1. Overview and file map

Everything that decides something is pure TypeScript in `stages/bloom` and `session`, in the `step(state, input) -> { state, events }` style of the other stages (`tech.md`, rule 1). The UI reads the state and draws it. Storage is behind a small port, so tests and the simulator never touch `localStorage`.

```
apps/garden-of-echoes/src/
  stages/bloom/
    garden.ts          new   types: GardenPoint, Stroke, Garden, PlantColour, COLOUR_CYCLE
    simplify.ts        new   Ramer-Douglas-Peucker with a growing tolerance, at most 128 points
    plant.ts           new   growPlant(points, seed, colour) -> Plant, pure and deterministic
    recorder.ts        new   the open stroke: add, close, the stroke rules of Req 3
    saveFormat.ts      new   encodeGarden, decodeGarden (version 1), validation
    gardenStore.ts     new   GardenStore port, the localStorage adapter, saveGarden with read-back
    rules.ts           replaced   the Bloom rule: drawing mode, drawing wrist, controls, undo, reset, limits
    content.ts/.json   replaced   drawing area candidates and control slots
  stages/shared/placeholderRule.ts, placeholderContent.ts   removed (Bloom was their last user)
  session/machine.ts         changed   event gardenSaved; SAVED keeps the bloom stage; no stageCompleted in BLOOM
  session/stageDriver.ts     changed   ActiveStage kind 'bloom'; control hit areas; the view lock holds during a stroke
  scene/bloomLayers.ts       new   the Bloom layer table
  scene/spriteSlot.ts        changed   bloom-backdrop, bloom-ground placeholders
  ui/BloomLayer.tsx          new   SVG overlay: the drawing area patch, the plants, the open stroke
  ui/GardenPreview.tsx       new   the saved plants on Home, in garden coordinates
  ui/GardenStage.tsx         changed   Bloom scene, overlay, save flow, keyboard controls; EndCard removed
  ui/Home.tsx, ui/App.tsx    changed   "Visit my garden", "Start a new journey"
  ui/EndCard.tsx (+ test)    removed
  copy/garden.ts             changed   the bloom lines
  dev/simulate/runSession.ts changed   the Bloom step; dev/simulate/bloomInvariants.ts new
tests/e2e/bloom-garden.spec.ts   new
```

## 2. Data types (`stages/bloom/garden.ts`)

```ts
/** A point in garden coordinates: 0..1 across the drawing area, origin top-left. */
type GardenPoint = readonly [x: number, y: number];

type PlantColour = 'bloomPink' | 'lanternWarm' | 'spiritBlue' | 'echoViolet' | 'spiritGold';
/** Decision 3: the colour of stroke i is COLOUR_CYCLE[i % 5]. Undo removes the last stroke, so the cycle steps back too. */
const COLOUR_CYCLE: readonly PlantColour[] = ['bloomPink', 'lanternWarm', 'spiritBlue', 'echoViolet', 'spiritGold'];

interface Stroke { readonly points: readonly GardenPoint[]; readonly seed: number; readonly colour: PlantColour }
interface Garden { readonly strokes: readonly Stroke[] }   // at most MAX_STROKES
```

The colours are the palette tokens of `art-and-motion.md`; `foliage` and its steps colour stems and leaves. `night`, `bone` and the greys are not in the cycle. All seven base colours are therefore on screen in Bloom (Req 1.2) once the backdrop and the first plants are drawn, and the placeholder backdrop uses `night`, `night3`, `moon` and `foliage`.

**Quantisation.** A stroke's points are rounded to 4 decimals when the stroke closes, before generation. The saved value holds the same numbers, so save -> load -> generate is exact (Req 6.6), with no float drift.

## 3. Strokes (`recorder.ts`, `simplify.ts`)

### 3.1 The recorder

```ts
interface Recorder { readonly open: readonly GardenPoint[] | null; readonly raw: number }
function stepRecorder(rec: Recorder, input: { inside: GardenPoint | null; close: boolean }): { rec: Recorder; closed: readonly GardenPoint[] | null }
```

- `inside` is the drawing wrist's position in garden coordinates this frame, or null when the wrist is invalid, not the drawing wrist, or outside 0..1 on either axis.
- `close` is true when drawing mode ends, a control is selected, or a suspension flag is set (Req 2.4, 3.2, 7.6).
- Null `inside` or `close` closes an open stroke. A non-null `inside` with no open stroke opens one at that point. An open stroke adds the point unless it is closer than `minPointDistance` to its last point (Req 3.6). At `maxRawPoints` the stroke closes (Req 5.3).
- The recorder never keeps a point from before a close, so no stroke can bridge a gap (Req 3.3). The property test feeds arbitrary sequences of `inside`/null/close and checks that every closed stroke is a contiguous run of non-null frames with no close inside it.

### 3.2 Simplification

`simplify(points, maxPoints = 128)`: Ramer-Douglas-Peucker with tolerance `simplifyEpsilon`. If the result has more than `maxPoints`, run it again with the tolerance doubled, until it fits. RDP always keeps the first and last points, and with a tolerance larger than the stroke's diameter it returns only them, so the loop ends (Req 5.2). Then the points are quantised (section 2), and consecutive duplicates after rounding are removed. A result with fewer than 2 points is dropped (Req 3.7).

## 4. Plant generation (`plant.ts`)

```ts
interface Leaf { readonly at: GardenPoint; readonly angle: number; readonly length: number; readonly width: number; readonly tone: 'foliage' | 'foliageLit' }
interface Bloom { readonly at: GardenPoint; readonly radius: number; readonly petals: number; readonly turn: number }
interface Plant { readonly stem: readonly GardenPoint[]; readonly leaves: readonly Leaf[]; readonly blooms: readonly Bloom[]; readonly colour: PlantColour }
function growPlant(points: readonly GardenPoint[], seed: number, colour: PlantColour, tuning = BLOOM_TUNING): Plant
```

- A local generator is made from the seed (`seedRng` of `marrow/challenges`, the same one the session uses). Nothing else is random.
- **Stem:** the stroke's points as they are (no smoothing that could leave the area).
- **Leaves:** walk the stem by arc length. A leaf every `leafSpacing` +/- a seeded jitter of 30%, starting half a spacing in, sides alternating. The angle is the stem tangent +/- 50 degrees (+/- a seeded 10). Length and width are seeded inside their tuned ranges. A stem shorter than one spacing has no leaves.
- **Blooms:** one at each end. If the two ends are closer than one bloom radius, there is one bloom at the last point. Petals 5 to 7, radius and turn seeded.
- **Bounds (Req 4.4):** every leaf tip and bloom edge lies within the area extended by `plantMargin`. Sizes are clamped so this holds: the largest leaf length and bloom radius are below the margin.
- No recognition: the function reads positions and arc length only (Req 4.3).

The UI draws a plant from this data: the stem as a path in `foliage`, leaves as two-arc shapes, blooms as petal rings in the plant colour with a `bone` centre and a thin `night` outline (colour is never the only signal, Req 10.5).

**Growth (Req 4.7).** The Bloom rule keeps, for each plant made in this session, the session time when its stroke closed. The renderer shows a growth value `g` in 0..1: the stem is drawn up to `g` of its length, leaves and blooms appear when the stem passes them. Full motion uses `growMs`, Gentle `growMs` x1.3, Reduced a fade of `reducedFadeMs` with the whole plant drawn. Loaded plants have `g = 1`. Growth runs on the session clock, so Pause and the tracking hold freeze it (Req 7.6).

## 5. Saving (`saveFormat.ts`, `gardenStore.ts`)

### 5.1 Format, version 1

```json
{ "v": 1, "strokes": [ { "p": [[0.1234, 0.5], [0.2, 0.41]], "s": 3735928559, "c": "bloomPink" } ] }
```

Key: `marrow.gardenOfEchoes.garden`. `decodeGarden(text: string | null): Garden | null` accepts the value only when all of these hold, and returns null otherwise. It never throws (it catches the JSON parse):

- an object with exactly the keys `v` and `strokes`, `v === 1`;
- `strokes` an array of at most 20;
- each stroke an object with exactly `p`, `s`, `c`; `p` an array of 2 to 128 pairs of finite numbers in 0..1, each with at most 4 decimals; `s` an integer in 0..2^32-1; `c` one of `COLOUR_CYCLE`.

Strict keys mean a future version must change `v`. A null result is the safe reset of Req 6.5: the game starts with an empty garden. The stored value is left as it is, and the next save replaces it, so nothing is destroyed by a read.

`encodeGarden(garden)` writes exactly this shape. The property tests: for any valid garden, `decodeGarden(encodeGarden(g))` deep-equals `g`, and `growPlant` over both gives deep-equal plants; for any string, any JSON value, and any single mutation of a valid save (a removed key, an added key, a wrong type, a number out of range, a cut string), `decodeGarden` returns either a valid garden or null, and never throws.

### 5.2 The store port

```ts
interface GardenStore { read(): string | null; write(text: string): void }   // both may throw
function browserGardenStore(): GardenStore   // localStorage, each access in try/catch inside saveGarden/loadGarden
function loadGarden(store: GardenStore): Garden | null
function saveGarden(store: GardenStore, garden: Garden): 'saved' | 'unavailable'
```

`saveGarden` encodes, writes, reads back, and returns `'saved'` only when the read-back string equals the written one (Req 6.2). A throw in either call, or a mismatch, returns `'unavailable'` (Req 6.3). Tests use an in-memory store and stores that throw on read, on write, or return another value.

Nothing else is ever written: not the calibration, the pose, the timings or the session seed (Req 6.4).

## 6. The Bloom rule (`stages/bloom/rules.ts`)

```ts
type ControlId = 'draw' | 'stop' | 'undo' | 'reset' | 'save' | 'resetKeep' | 'resetClear';

interface BloomState {
  readonly garden: Garden;                       // the strokes, loaded or drawn
  readonly bornAtMs: readonly (number | null)[]; // per stroke: session time it closed, null for loaded ones
  readonly clockMs: number;                      // session time in the stage
  readonly mode: 'idle' | 'drawing' | 'confirmReset';
  readonly drawingWrist: WristId | null;
  readonly recorder: Recorder;
  readonly rng: Rng;                             // the stroke seeds (Req 4.5), seeded from the session's generator at activation
}

type BloomInput = {
  readonly selected: readonly { targetId: string; wrist: WristId }[];   // this frame's dwell selections and keyboard presses
  readonly drawing: GardenPoint | null;   // the drawing wrist's garden point this frame, or null (section 7.3)
  readonly suspended: boolean;
  readonly dtMs: number;                  // session delta
};
type BloomEvent =
  | { kind: 'drawingStarted'; wrist: WristId } | { kind: 'drawingEnded' }
  | { kind: 'plantGrown'; index: number } | { kind: 'strokeDropped' }
  | { kind: 'undone' } | { kind: 'resetAsked' } | { kind: 'resetKept' } | { kind: 'gardenCleared' }
  | { kind: 'saveRequested' } | { kind: 'full' };
function stepBloom(state: BloomState, input: BloomInput): { state: BloomState; events: BloomEvent[] }
function activeControls(state: BloomState): ControlId[]
```

**Active controls.** `idle`: draw (unless the garden is full), undo (if any stroke), reset (if any stroke), save. `drawing`: stop, undo, reset, save. `confirmReset`: resetKeep and resetClear only, in the slots of undo and save, so the confirmation needs no new reach.

**Order in a step.** (1) Selections, in order. Any selection closes the open stroke first (Req 2.4). `draw` -> mode `drawing`, the selection's wrist is the drawing wrist (Req 2.1). `stop` -> `idle` (Req 2.2). `undo` removes the last stroke and its birth time (Req 5.4). `reset` -> `confirmReset`; `resetKeep` -> back to the mode before; `resetClear` -> empty garden, `idle` (Req 5.5). `save` emits `saveRequested`; the rule does not do I/O. (2) The recorder, with `close` set when not drawing or suspended (Req 7.6). A closed stroke is simplified; if it survives, it takes the next seed and `COLOUR_CYCLE[strokes.length % 5]`, and its birth time is `clockMs`. (3) At 20 strokes, drawing mode ends and `full` is emitted (Req 5.1). (4) `clockMs` advances by `dtMs` unless suspended.

The other wrist never reaches the recorder: `drawing` is computed by the driver from the drawing wrist only (Req 2.3).

## 7. Session machine and the stage driver

### 7.1 Machine (`session/machine.ts`)

- New event `{ kind: 'gardenSaved' }`. In `BLOOM`: move to `SAVED`, the stage stays `bloom` (Req 7.2, 7.3). In `SAVED`: stay, no effect. Anywhere else: refused with `'phase'`.
- `stageCompleted` with `bloom` is refused: Bloom never completes. The rest of the single-transition rule is unchanged.
- `targetsActive` is true in `SAVED` as in `BLOOM`.
- `endCardShown` and the end card's phase handling are removed with the end card (Req 7.5).
- The doc comment on `stage` changes: null in SETUP, CALIBRATING and TRAVELLING.

A failed save sends no event, so the state does not change (Req 7.4).

### 7.2 Driver (`session/stageDriver.ts`)

- `ActiveStage` gains `{ kind: 'bloom'; id: 'bloom'; rule: BloomState; area: AreaRect; controls: Record<ControlSlot, WorldPoint>; round }`, and the placeholder kind is removed. `PlaceholderStageId` and `GardenContent.placeholders` go; `GardenContent.bloom` is added.
- `GardenEnv` gains `garden: Garden` (the loaded one, or empty). Activation copies it into the rule (Req 8.3).
- `GardenFrame` gains `keyControls?: readonly ControlId[]` for keyboard presses that act at once (Stop/Finish, and the keyboard stroke of section 8.3), and `gardenSaved?: boolean`, set by the UI after a `'saved'` result. The driver turns it into the session event.
- The dwell selections now pass their wrist to the rule (`DwellEvent.wrist`).
- `activeHitAreas` and `drawnTargetsOf` include the active controls, by control slot. The ids are `bloom.<control>`.
- The view lock: `stepView(..., dwellActive || strokeOpen, ...)`. The held offset is the one from the frame the stroke opened (Req 3.5). Nothing else in `stepView` changes.
- `instructionKeyOf` returns the Bloom line from the mode and the garden (section 9).

### 7.3 From pointer to garden point

For the drawing wrist's pointer, if valid: `screenToWorld(pos, view with the interaction head of this frame)` on the interaction layer, then `((wx - area.x) / area.w, (wy - area.y) / area.h)`. Outside 0..1 -> null. This is the same function and the same head that the hit areas use, so what the player sees under the wisp is where the point lands (steering 8, steering 10.3).

### 7.4 Placement (Req 1.5, 1.6)

`content.json` lists drawing area candidates on the interaction layer, largest first, and six control slots around them (two left, two right, two below), with more slots than controls as steering 4 asks.

- An area is usable when a grid of probe circles covering it (spacing of one comfort cell, radius half a cell diagonal, expanded by the maximum interaction parallax) all pass the same usability check as a slot (`placeRound`'s check). The first usable candidate is used.
- The four control roles (draw/stop, undo, reset, save) take usable control slots with `placeRound`, never overlapping the chosen area.
- No usable area or fewer than four usable control slots -> the existing `noSlot` effect and the "Retry calibration" / "Try without camera" screen.

`?start=bloom` uses the full frame as reach, so the largest area is used there.

## 8. UI

### 8.1 Scene (`scene/bloomLayers.ts`)

Four layers in the forest layer model: backdrop (`bloom-backdrop`), ground (`bloom-ground`), the interaction layer (`factor` = `TUNING.interactionFactor`) with the control targets, and a foreground of placeholder blossoms outside the middle band. The registry returns placeholders until the files exist (Req 1.3). Every file is drawn coloured only: no grey version, reveal 1 (Req 1.2). Overscan on every layer.

### 8.2 `BloomLayer.tsx`

A DOM SVG over the play area, as `DwellRing` is: `aria-hidden`, no pointer events. Each frame it projects with `worldToScreen` on the interaction layer and the interaction head offset:

- the drawing area: a soft radial patch of `foliageLit` with a dashed `bone` outline at 50% (Req 1.4, 10.5);
- every plant at its growth value (section 4);
- the open stroke as a line in its coming colour, 3 px with a `night` outline (Req 3.8).

Test hooks: each plant group has `data-testid="plant"`, `data-index` and `data-points` (the points joined to a string), so Playwright compares plants without screenshots (Req 9.3).

### 8.3 Controls and keyboard

The controls are world targets with dwell rings and shape marks (draw: a quill, stop: a square, undo: a curved arrow, reset: a circle of leaves, save: a seed). In simulated-input mode each has a DOM button in the hall-level Req 14.3 pattern (`keyboardTargets.ts` extended): holding `Enter` or `Space` holds the pointer on the control.

Stop/Finish also has an always-present DOM button while drawing that acts at once, in every input mode (Req 2.7).

Keyboard drawing (Req 10.2): in drawing mode, the keyboard row adds "Draw a line", which acts at once and adds a seeded stroke: a gentle arc between two seeded points inside the area, through the same simplify and grow path. **This is an owner decision to confirm (section 12).**

### 8.4 The save flow

`saveRequested` -> `saveGarden(browserGardenStore(), garden)`. `'saved'` -> the line "Your garden is saved." in the instruction band and the `aria-live` region, and `gardenSaved: true` on the next frame. `'unavailable'` -> the storage message of `accessibility-and-copy.md`, the same way, and no event (Req 6.2, 6.3, 10.6). The line stays until the next action.

### 8.5 Home and App (Req 8)

At app start, `loadGarden(browserGardenStore())` runs once. With a garden, Home shows `GardenPreview` (the plants drawn at full growth in a small framed SVG in garden coordinates, `aria-label` "Your saved garden") and "Visit my garden" and "Start a new journey" instead of "Start"; "Try without camera" stays under them (Req 8.5). "Visit my garden" runs the normal setup and calibration, then sends `startAt: bloom` instead of entering the forest (Req 8.2). "Start a new journey" is today's Start (Req 8.3). Without a garden, Home is unchanged (Req 8.4).

## 9. Copy (`copy/garden.ts`)

| Key | Text |
|---|---|
| `bloom.idle` | Hold your light on the quill. |
| `bloom.drawing` | Draw in the glowing ground. |
| `bloom.full` | Your garden is full of flowers. |
| `bloom.confirm` | Clear the whole garden? |
| `bloom.saved` | Your garden is saved. |
| `bloom.unavailable` | Your garden couldn't be saved on this browser. It stays here until you leave. |
| `bloom.keyDraw` | Draw |
| `bloom.keyStop` | Stop |
| `bloom.keyUndo` | Undo |
| `bloom.keyReset` | Start over |
| `bloom.keySave` | Save my garden |
| `bloom.keyKeep` | Keep it |
| `bloom.keyClear` | Clear it |
| `bloom.keyLine` | Draw a line |
| `bloom.keys` | Garden controls |
| `home.visit` | Visit my garden |
| `home.newJourney` | Start a new journey |
| `home.preview` | Your saved garden |

`bloom.target` is removed in task 4 and `end.card` with the end card in task 5. The storage line is taken word for word from the steering file; it is longer than eight words because the steering file fixes it. The copy test reads this table (one key per row, as the tables of garden-level and hall-level).

## 10. Tuning (`stages/bloom/tuning.ts`, `BLOOM_TUNING`) — new values, for the owner's approval

| Name | Value | Why |
|---|---|---|
| `maxStrokes` | 20 | Prompt 5A |
| `maxPoints` | 128 | Prompt 5A |
| `maxRawPoints` | 1024 | about 30 s of drawing at 30 fps |
| `minPointDistance` | 0.005 | garden units; filters jitter of a still hand |
| `simplifyEpsilon` | 0.004 | garden units; first tolerance of RDP |
| `leafSpacing` | 0.06 | about 8 leaves across the area |
| `leafLength` | 0.02 to 0.035 | |
| `bloomRadius` | 0.025 to 0.045 | |
| `plantMargin` | 0.06 | larger than the largest leaf and bloom |
| `growMs` | 1200 | Full; Gentle x1.3 |
| `reducedFadeMs` | 600 | at least the 300 ms of the light-change rule |

## 11. Testing

| Req | Test |
|---|---|
| 3.3, 3.2 | `recorder.properties.test.ts`: no stroke across an invalid frame or a close, no point outside 0..1 |
| 2.3 | `rules.properties.test.ts`: with two wrists, every stroke point comes from the drawing wrist |
| 5.2 | `simplify.properties.test.ts`: at most 128, ends kept, idempotent on its output |
| 4.2, 4.4 | `plant.properties.test.ts`: deterministic, inside the area plus margin |
| 6.5, 6.6 | `saveFormat.properties.test.ts`: round trip; arbitrary strings, JSON and mutations never throw and never give a partial garden |
| 6.2, 6.3 | `gardenStore.test.ts`: read-back, throwing stores, mismatch |
| 5.1, 5.4, 5.5 | `rules.test.ts`: full garden, undo, the reset confirmation, the colour cycle steps back with undo |
| 7 | `machine.test.ts`: one `BLOOM`, one `SAVED`, refused `stageCompleted` in Bloom, no change on a failed save |
| 1.5, 1.7 | `bloomPlacement.test.ts`: area and controls reachable for every head offset, no overlap, nothing active before travel stops |
| 3.5 | `stageDriver.test.ts`: the interaction head is held during a stroke and eases back after |
| 8 | `Home.test.tsx` with and without a garden |
| 9.3 | `tests/e2e/bloom-garden.spec.ts` |

Mutations: only for the named invariant properties (steering 10.7: the stroke gap and the save round trip), 3 to 5 each, as the earlier specs did.

## 12. Decisions for the owner, and gaps

1. **Keyboard drawing** (section 8.3): a "Draw a line" key adds a seeded arc, so Bloom can be finished by keyboard (`product.md`, simulated input reaches the end). The alternative is that keyboard players save an empty garden, which still completes the session.
2. **Tuning values** of section 10 are new and need approval.
3. **Fallback area** (Req 1.6): smaller authored areas before the no-slot screen. This is an addition to Prompt 5A.
4. **Plants are drawn in a DOM SVG overlay**, not in the Pixi scene: world-view's Scene Manager has no port for shapes that change every frame. This is a gap in world-view, recorded here and not patched. The overlay uses world-view's `worldToScreen`, so the one-projection rule holds.
5. **Placeholder removal**: `placeholderRule.ts` and `placeholderContent.ts` are deleted with their tests, since Bloom was their last user. Tests that name the placeholder Bloom (`calibratedPlacement.test.ts`, `sharedPoints.test.ts`, `distinctPlacement.test.ts`, `hold.properties.test.ts`, `stageDriver.test.ts`, the e2e files) are updated to the Bloom controls.
