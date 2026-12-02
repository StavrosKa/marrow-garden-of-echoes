# Architecture

## World view

This section describes the code of `packages/world-view` and of the slice in `apps/garden-of-echoes/src/dev/world`, as it is written. The design is `.kiro/specs/world-view/design.md`. Where the code differs from it, the section "Differences from the design" says so. Each statement names the file that holds it. The camera path (manual steps M1 to M6 of `.kiro/specs/world-view/tasks.md`) has not been run by the user, so nothing here says that the camera path was verified.

### Entry points

- `world-view` is `packages/world-view/src/core/index.ts`. It exports the pure code: `TUNING`, `validateTuning`, `worldToScreen`, `screenToWorld`, `targetScreen`, `parallaxMargin`, `edgeOverscan`, `backdropRect`, `createGlide`, `stepGlide`, `createLock`, `stepLock`, `motionProfile`, `createTravel`, `startTravel`, `stepTravel`, `resolveLayerTable`, `validateLayerTable`, `validateSegment`, `checkDepthScaling`, and their types. It imports only `marrow/core`.
- `world-view/pixi` is `packages/world-view/src/pixi/index.ts`. Its one function, `createSceneManager(options)`, wraps `createSceneManager(options, ports)` from `sceneManager.ts` with `createPixiPorts()` from `pixiPorts.ts`. It exports the types `SceneManager`, `SceneManagerOptions`, `SceneLayerSpec`, `ShapeSpec`, `SceneTarget`, `FrameData`, `HitCircle` and `DebugEntry`.
- The app imports only these two entries (`tests/dependency-graph.test.ts`, "the app imports only from packages").

### Per-frame data flow

Each rendered frame runs in two parts. The Scene Manager's tick calls the slice, the slice returns the frame data, the Scene Manager draws, and then the slice takes the dwell step. Both parts are in the files named below.

Scene Manager tick (`packages/world-view/src/pixi/sceneManager.ts`, `tick`, with `frameLoop.ts`):
1. `createFrameLoop` requests the next animation frame before the tick runs. The raw delta is the difference of the `requestAnimationFrame` timestamps, zero on the first tick, and is not clamped.
2. If the size observer set the dirty flag, `readSize` reads the host size. A new aspect replaces the projection frame object and redraws the backdrops and shapes. A zero width or height skips the rest of the tick.
3. The resolution is `min(devicePixelRatio, maxPixelRatio)`, read every tick.
4. `options.getFrame(rawDt)` returns the `FrameData`. The slice does all the stepping here.
5. Each layer container gets `layerTransform(spec, view, frame)`. The interaction layer's decor uses `interactionView`, the other layers use `view`. A culled layer is hidden.
6. `applyTargets` (`targets.ts`) calls `targetScreen` once per target, writes the display position, depth scale and visibility, and returns the hit circles. It returns none while `travelling` is true.
7. The cover alpha and the accent alpha are set, then `app.render()`, then `onFrame(circles)`.

Slice, the step before the draw (`apps/garden-of-echoes/src/dev/world/worldRun.ts`, `stepWorldFrame`, called from `worldSession.ts`, `frameData`):
1. `presenceDelta` gives the tracking step its presence time (camera mode only, `stepTracking`).
2. `stepClocks` from marrow gives the presence and session deltas, with the pause, hidden and tracking-hold flags. It is the only place that clamps the frame delta.
3. `stepHeadView` (marrow) runs in both modes. The head driver's value replaces its output while it is on (`headDriver.ts`).
4. The motion level is read from the settings store, and `motionProfile` gives the head multiplier. The target is the head output times that multiplier.
5. `stepGlide` gives the live head from the target.
6. `lockRequested` is true when a dwell owns an active target. The dwell state is the one after the previous frame, so the lock never reads the dwell of the frame it is computing.
7. `stepLock` gives the interaction head (held or live) and the decorative head (always the live head).
8. The reward timer runs on the session clock once both stop-1 targets are selected. At `rewardDelayMs` it calls `startTravel`, and `stepTravel` runs with the session delta (zero in the frame that starts the travel).
9. The two views are built once: `view` with the decorative head and `interactionView` with the interaction head. The shown and active sets follow the stops and the phase of the travel. The result is the `FrameData`.

After the render (`worldRun.ts`, `afterRender`, called from `worldSession.ts`, `afterFrame`): `stepDwell` (marrow) receives the circles of this frame, filtered to the active ids, and the pointers of this frame, with the presence delta. A completed dwell adds the target to `selected` and produces a selection event with the `lanternWarm` token. `worldSession.ts` then calls `setTargetColour`.

Restart (`restartRun`) makes new states and a new generation for the activation ids. The driver, the neutral head and the tracking lifecycle are kept.

### Tuning keys

`packages/world-view/src/core/tuning.ts` holds 31 keys in one frozen object, with `validateTuning(t, marrow)` as the check. Each key carries a `tune` or `rule` label in the interface and in `TUNING`; `tests/world-view-tuning-labels.test.ts` checks the labels. The keys are:

- Parallax and projection: `limitX` (rule), `limitY` (rule), `interactionFactor`, `nearPlane`, `vanishingPointY`, `maxAspect`.
- Layer table and depth scaling: `layersMin` (rule), `layersMax` (rule), `horizonDepth`, `foregroundDepth`, `journeyHorizonMaxMove`, `journeyForegroundMinGrowth`, `doorHorizonMaxMove`, `doorForegroundMinGrowth`.
- Glide and lock: `glideTauMs`, `glideCapPerS`, `glideEpsilon`, `lockEaseMs`.
- Travel: `journeyMinMs`, `journeyMaxMs`, `doorMs`, `arrivalToleranceMs`, `crossFadeMs`, `minFadeMs` (rule).
- Motion profile: `gentleHeadMultiplier`, `gentleTravelMultiplier`, `gentleAmbientAmplitude`, `gentleAmbientSpeed`, `reducedAmbientAmplitude`, `reducedAmbientSpeed`.
- Scene Manager: `maxPixelRatio`.

The number 1 of the Full level and 0 of the Reduced head multiplier are named constants in `motion.ts`, and the frame-delta clamp, the hit radius and the light-ease minimum stay in marrow's `TUNING`.

### The Scene Manager seam

`packages/world-view/src/pixi/ports.ts` defines the seam. The Scene Manager and its tests use only these interfaces:

- `PixiPorts`: `requestFrame`, `cancelFrame`, `devicePixelRatio`, `observeSize(host, callback)` (returns the disconnect), `attachView(host, view)`, `createApplication`, `createContainer`, `createGraphics`.
- `PixiApplicationLike`: `stage`, `canvas`, `init`, `resize`, `render`, `destroy`.
- `ContainerLike`, `GraphicsLike` and `DisplayLike` (the display object of a target: `position.set`, `setDepthScale`, `visible`).
- `HostLike`: `clientWidth`, `clientHeight` and `style.touchAction`. An `HTMLElement` satisfies it.

`packages/world-view/src/pixi/pixiPorts.ts` is the only file that imports `pixi.js` at run time. `sceneManager.test.ts` and `targets.test.ts` use fakes of these interfaces (`fakes.ts`), so no test loads Pixi.

### The slice

The slice is in `apps/garden-of-echoes/src/dev/world`, and reaches the route `?playground=world` through `route.ts` and the dynamic import in `main.tsx`.

- Content and validation: `forestSlice.json` (six layers, two segments, two stops), `worldContent.ts` (`validateWorldContent`, `loadWorldContent`, `frontClearanceIssues`), `sceneSpec.ts` (content and theme to the Scene Manager's layer and target specs), `constants.ts` (the app values).
- Placement: `placementSetup.ts` (`mouseComfort` from marrow's `chooseWholeScreen`, `cameraComfort` from `markAllValid`, `placeStops`).
- Frame logic: `worldRun.ts` (above), `headDriver.ts`, `cameraNeutral.ts` (the neutral head, recorded only from a frame with the nose and both shoulders valid), `debugSnapshot.ts` (the frozen snapshot).
- Browser glue: `worldSession.ts` (the Scene Manager, the Pointer Source and the Camera Source, and the screen state), `WorldPlayground.tsx` (the screens and `window.__worldPlayground`, only under the route), `StartPanel.tsx`, `DebugPanel.tsx`, `world.css`.
- Colours come from `apps/garden-of-echoes/src/ui/theme.ts`.

### Differences from the design

These are the differences found by comparing the code with sections 1 to 8 of `design.md` as it is now. Each one names its file. Sections 9 to 11 of the design were not compared with the code in this pass, so differences there, if any, are not listed.

1. The play area is fixed at 960 by 540 CSS px (`world.css`, `.play-area`), and `worldSession.ts` uses the fixed aspect `DEFAULT_ASPECT` for every projection. The Scene Manager redraws on an aspect change, but the slice never re-runs placement on a change of size. Design 11 item 7 says it re-runs placement on a change of aspect.
2. The theme has a token `lanternGlow` (`#FFE2A0`, `theme.ts`) that the design does not list. The slice uses it for the focus ring: `WorldPlayground.tsx` sets `--slice-glow` from it and `world.css` draws `button:focus-visible` with that outline. Design 11 item 9 lists only the grey ramp, `night` and `lanternWarm`.
3. The session's React update is throttled. `worldSession.ts`, `afterFrame`, notifies `WorldPlayground.tsx` (`session.subscribe(rerender)`) at once when the frame changes a selection or the hold, the waiting line, the restart button or the travel phase. Otherwise it notifies at most once per `DEBUG_REFRESH_MS` (100 ms, `constants.ts`) of frame time, counted from the raw frame deltas. Every other notify (start, pause, exit, restart, centre, head driver, segment and motion changes, notices) is immediate, and `session.snapshot()` is not throttled. The design does not say how often the React side is updated.
4. The shape drawing functions differ from design 1.2. `shapes.ts` has `drawBackdrop(graphics, rect, colour)` with no alpha, and `drawShapes(graphics, shapes, aspect, accent)` with a fourth argument. The file draws through the `GraphicsLike` port and imports no `pixi.js` type.
5. `motionRank` in `motion.ts` returns a `number`, the index of the level in the order Reduced, Gentle, Full. Design 1.1 gives its type as `0 | 1 | 2`.
6. `fadeCover` in `travel.ts` reads `maxClockStepMs` from marrow's `TUNING` directly, not from the `tuning` argument that `stepTravel` receives. The design's convention is that every function reads its numbers from the tuning parameter it takes.
7. `stepTravel` in `travel.ts`, stage 4, clamps the eased value to 0..1 with `Math.min` and `Math.max` after `smootherstep`, which already clamps. Design 4.3 has no clamp at that stage.

### Test and check references

- The coverage of the requirements is `.kiro/specs/world-view/coverage.md`, checked by `tests/world-view-coverage.test.ts`.
- The Req 2.2 scan (no `depth - travel` pattern in `src/pixi` or the app) is one of the tests of that file.

## Whisper Hall (level 2)

The hall is built by the hall-level spec (`.kiro/specs/hall-level`). The parts, from the bottom up:

- **`marrow/challenges/sequenceRecall.ts`** is a pure reducer in the style of `stepAttention`: `stepRecall(state, input, dtMs)` returns the next state and the events of the step. It plays a sequence of opaque ids (lead-in, one item at a time, input closed), opens the player's turn with a `yourTurn` event, judges selections, replays on request without a mistake, and after three mistakes runs a help step: it shortens the sequence once (never below `minLength`), and otherwise gives the next item (`given`), so help always finishes a round in at most `helpAfter * (length + 1)` mistakes. Its numbers are in `challenges/recallTuning.ts`.
- **The session machine** has a phase `AT_DOOR`. The route marks the `doorHall` travel as gated. When journey B arrives the machine stops there, with no stage active and no time running, and the event `doorOpened` starts the door travel and shows the hall title. `travelDistanceOf(session)` is the one place that says the travel distance of the view, also for a `?start=whisper-hall` that has no travel yet.
- **`stages/whisper-hall`**: `content.json` (version 2: the door slot, three echo objects with a note and a shape mark, seven candidate slots, rounds 2 and 3, six candles), `rules.ts` (the door target, and the Echo challenge: two rounds over the recall reducer, the candles and the warmth of the room that only rise, one completion), `tuning.ts`, `backDoor.ts` (the leaf and the doorway of each door as a function of the session), `lighting.ts` (the eased light of the candles and the room over the session clock).
- **`session/stageDriver.ts`** has two stage kinds, `hall-door` and `hall`. The door target and the four targets of the Echo challenge (three echo objects and the replay target) are placed through `placeRound` into the comfort region, once. Each entry of each attempt is its own activation period, and a pointer that is inside a target when the player's turn opens is gated until it has left (the dwell latch of marrow covers a target that was just selected).
- **Drawing.** The Pixi scene has a `hall` backdrop of placeholder layers and the echo discs. The doors, the six candles, the warm wash and the shape marks with the glow of the cue are DOM elements painted by the frame loop into one layer (`ui/hallDecor.ts`), in camera and simulated input alike, because a Scene Manager target is a disc or an image and its layers are static, and the world-view API does not change. Every change of light is a CSS transition of at least 300 ms.
- **Sound.** `audio/tonePlayer.ts` takes a tail for a note, and `GardenAudio.playEcho(index, note)` plays the note of an echo object (from the content) with the hall's tail. The cue is returned whatever the audio does, so the round is playable with audio muted.
- **Simulation.** `dev/simulate/runSession.ts` plays the door and both rounds with the profile's answers (`chooseRecall` in `marrow/sim`), runs three probes (a completion in front of the door, a pointer held during the playback, one replay) and checks the invariants of `dev/simulate/hallInvariants.ts`.

Differences from the hall-level design: the DOM decoration above (the design drew doors and candles in Pixi); the hall invariants live in the app and not in `marrow/sim`; the effect that carries the hall's events is `hall`; the head scale 0.6 applies inside the hall only; the notes live in the content and `playEcho` takes the note; the keyboard equivalent of requirement 14.3 is not built.

## Bloom (the finale)

Bloom is built by the bloom-garden spec (`.kiro/specs/bloom-garden`), written with Claude Code. The parts, from the bottom up:

- **`stages/bloom`, pure.** `garden.ts` (a garden is a list of strokes: points in garden coordinates 0..1 across the drawing area, a seed and a palette colour; points are kept to 4 decimals), `recorder.ts` (the open stroke: a gap or a close always ends it, so a stroke never bridges a gap), `simplify.ts` (Ramer-Douglas-Peucker with a doubling tolerance, at most 128 points), `plant.ts` (`growPlant`: a stem, leaves by arc length on alternate sides, a bloom at each end; deterministic from the points, the seed and the colour, with no recognition), `growth.ts` (the drawn share of a plant by motion level), `rules.ts` (`stepBloom`: drawing mode with the wrist that selected Draw, the controls, undo, the reset question, the limit of 20 strokes, the keyboard line, and an `epoch` that makes every control a new activation after each change), `placement.ts` (the largest drawing area that one active wrist reaches whole, probed with `isSlotUsable`, and the control slots that keep clear of it), `saveFormat.ts` and `gardenStore.ts` (version 1, strict, whole or nothing; "saved" only after a read-back).
- **The session machine.** Bloom has no `stageCompleted`. The event `gardenSaved` moves `BLOOM` to `SAVED` once, and the stage stays active, so the garden stays open after saving. `travelDistanceOf` puts a `?start=bloom` session at the arrival of the garden threshold.
- **`session/stageDriver.ts`** has the stage kind `bloom`: the area, the four control places (Draw/Stop, Undo or "Keep it", Reset, Save or "Clear it"), a place gate after a selection, each wrist's garden point through `screenToWorld` on the Bloom layer, and the view lock while a stroke is open. "Save my garden" only emits `saveRequested`; the UI writes, reads back and sends `gardenSaved`.
- **Drawing.** The Pixi scene has a `bloom` backdrop (`scene/bloomLayers.ts`, fully coloured placeholders until `bloom-backdrop` and `bloom-ground` arrive). The drawing area, the plants and the open stroke are SVG paths painted by the frame loop (`ui/bloomDecor.ts`), and the control marks join the hall's DOM decoration layer, because the Scene Manager has no shapes that change every frame. Home draws the saved plants with the same paths (`ui/GardenPreview.tsx`).
- **Home.** With a saved garden, Home shows it and offers "Visit my garden" (setup and calibration, then the stage at `bloom`) and "Start a new journey".
- **Simulation.** `dev/simulate/runSession.ts` draws three strokes in Bloom for every profile, with the other wrist inside the area and a one-frame tracking gap in some strokes, saves, and checks the invariants of `dev/simulate/bloomInvariants.ts` (a plant holds only the points of the run that closed; a save round-trips).

Differences from the bloom-garden design: the plants are painted like the hall's decoration, not by a React `BloomLayer.tsx`; Bloom has one steady row of buttons (Stop and "Draw a line" are disabled outside drawing mode), so the play area never moves; the control `epoch` is an addition, found by the simulator (without it Draw could not be selected a second time).

## The session (the whole game)

The game is one session that walks a fixed route. The garden-level spec (`.kiro/specs/garden-level`) built the parts below.

- **The route** (`session/stageOrder.ts`) is data: Lantern Glade, journey A, Whisper Glade, journey B, the hall door (a gated travel), Whisper Hall, the garden door, Bloom. The four stage ids are used unchanged in code, content, URLs and tests, and `?start=<stage>` begins at one of them.
- **The session machine** (`session/machine.ts`) is a pure reducer, `stepSession(state, event, input)`, that returns the next state and its effects. It reads no clock and no randomness, and it knows nothing about what a stage holds. The phases are `SETUP`, `CALIBRATING`, `ENTERING`, `PLAYING`, `CELEBRATING`, `TRAVELLING`, `AT_DOOR`, `BLOOM` and `SAVED`. The events are `setupDone`, `calibrated`, `startAt`, `stageCompleted`, `doorOpened` and `gardenSaved`. A step makes at most one transition, and a step that makes one adds no time. Pause and a tracking hold stop its timers.
- **The setup flow** (`session/setupState.ts`) is a second pure reducer over the screens Home, camera permission, hand choice, calibration, the stage and the no-usable-slot screen. The camera is requested only from the click of "Use the camera". A camera that is denied or missing enters simulated input at once, and the stage then shows the label "Simulated input".
- **Calibration** runs once, before the first stage. Its demand (`session/calibrationDemand.ts`) is the slots of the stage that needs the most targets at once, the four lanterns, projected at the rest view as `placeRound` projects them.
- **The input of one frame** (`session/inputFrame.ts`) is shared with the input playground: presence time, the new pose frame, tracking, the head view, the pointer filter, calibration and the one mapping, in that order. The dwell and the stage rules run after it, on the screen pointers it gives. `session/lowRate.ts` counts delivered pose frames and, once per session, says when the quiet hint "More light, face the window." is due. It never changes a target size.
- **The stage driver** (`session/stageDriver.ts`) is the per-frame glue, `stepGarden`, also pure. It has one stage kind for each stage: `lantern`, `whisper`, `hall-door`, `hall` and `bloom`. A round is placed once, through `stages/shared/placeRound.ts`, into the player's comfort region, and the help levels are read once per round by `session/roundSnapshot.ts`, so a change during a round never reaches it. The seeded generator of the session orders the Whisper Glade presentations and gives Bloom its stage seed.
- **Content** of each stage is a `content.json` with a version and a validator that names the broken field, and one test per stage (`registerContract`) breaks the shipped file in several ways and checks that each one is reported. Authored slots are points in world space (`x`, `y`, `depth`, `anchor`), and `shared/slots.ts` reads them.

## Lantern Glade (level 1, first stage)

The first stage starts the session and is the only one that waits in `ENTERING` for its title.

- **`stages/lantern-glade/rules.ts`** is pure and reads no clock, no randomness and no help level. `createLanternGlade` takes the content and a placed round with at least four slots, and `stepLanternGlade` lights the active lantern when it is selected. There are four lanterns with the notes C4, D4, E4 and G4. Each lit lantern reveals one patch of colour, and the fourth completes the stage and lights the path. The rule holds no text; the line shown is a copy key that the driver looks up.
- **`content.json`** gives the four candidate slots in world space and the two copy keys, `lantern.first` and `lantern.next`.
- **`scene.ts`** turns the state into Scene Manager targets: each lantern sits at its placed point and uses the unlit or lit sprite. The logic does not change when the sprites change.
- Lanterns are shown one at a time. If the player's reach gives fewer than four distinct slots, a lantern may reuse a slot after the hand has left it, and the driver holds the next lantern back while the hand stays on that point (garden-level requirement 10.5). Whisper Glade needs two distinct points and has no such fallback.

## Whisper Glade (level 1, second stage)

The second stage is an attention round, and then a choice of path.

- **`stages/whisper-glade/rules.ts`** wraps the attention round of `marrow/challenges`. There are two spirits, the blue drop and the gold leaf, and two blocks of three presentations. Each block has a rule that says which spirit to select and which to let pass, and a demonstration comes between the blocks. A seeded generator orders the presentations inside each block. Selecting the wrong spirit is a mistake, and "Continue with help" ends a demonstration and completes the presentation with help.
- **`pathChoice.ts`** opens when the attention round has finished. There are two targets: the fireflies on the left and the candles on the right, and either hand can select either one. The choice is stored only as the dressing of journey B and changes nothing else. The journey B segment is the same for both options.
- Choosing a path completes the stage. The driver emits `pathChosen` with the option, and the session moves on to journey B.
- **`content.json`** gives the two spirit slots, the two path slots and the blocks.

## The saved garden

Bloom keeps one value in the browser's `localStorage`, under the key `marrow.gardenOfEchoes.garden` (`stages/bloom/gardenStore.ts`). The value is `{ "v": 1, "strokes": [ { "p": [[x, y], ...], "s": seed, "c": colour } ] }` (`stages/bloom/saveFormat.ts`). It holds the version and, for each stroke, its points, a seed and a palette colour. It holds no camera data, pose, timing or calibration. A saved garden is read whole or not at all, and a store that throws is turned into a plain result, so nothing reaches the player as an error. "Saved" is shown only after the value has been read back. Home reads the same key to show the saved plants.
