# Implementation plan: hall-level

This plan builds the hall-level spec in seven tasks. Each task is one commit, starts from finished and tested work, and leaves the game playable from Home to the end card. Requirement numbers refer to `requirements.md`, and section numbers refer to `design.md`.

Rules for every task:

- A task is done only when `npm run typecheck`, `npm run lint` and `npm test` pass. Tasks 6 and 7 also run `npm run test:e2e`, and tasks 5 to 7 also run `npm run simulate -- --seed 42 --runs 50`. The task reports the output.
- Tests use the test files and titles of `design.md` section 6. A test that has no title there gets a title that starts with the requirement ids it covers.
- Tests read numbers from `RECALL_TUNING`, `HALL_TUNING`, `ATTENTION_TUNING`, `SIM_PROFILES`, `APP_SESSION_TUNING` or the world-view `TUNING`. A literal is allowed only when it is a row of a table in `requirements.md`.
- Tasks marked "stop after plan" write a plan of files, signatures and tests in the chat, then stop. The owner reviews it before any code is written.
- A task that needs a change to `requirements.md` or `design.md`, a new dependency, a lint exception, a relaxed rule, or a deploy stops and asks. Nothing else needs asking.
- The agent creates no images (Requirement 15.6). Throwaway files go in `.scratch/` and are deleted when the task is done.
- Work is committed on `main`, one commit per task, as in garden-level. A push happens only after the owner says so. If a push is rejected, stop and report. Never force-push.
- Each task adds a short entry to `docs/kiro-journal.md`: what was built, what was measured, what was decided.

## Tasks

- [ ] 1. Recall primitive (stop after plan)
  - 1.1 `packages/marrow/src/challenges/recallTuning.ts`: `RECALL_TUNING` with its `tune` and `rule` labels, `recallWindowsFor`, `validateRecallTuning(t, uiMinLightEaseMs)`. Tests in `recallTuning.test.ts`: the shipped values validate, Reduced uses the Gentle values, and one rejection test per rule (`itemMs` below twice the ease, `offerHelp` not below `helpStep`, `minLength` below 1).
  - 1.2 `challenges/sequenceRecall.ts`: `createRecall`, `stepRecall`, `isInputOpen`, with the types, the time model, the help step and the bound of `design.md` section 2.2. Example tests in `sequenceRecall.test.ts`: the playback schedule with a large `dtMs` emits every crossed event in order; a selection during playback changes nothing; `yourTurn` precedes the first accepted selection; a wrong item is a mistake and restarts at `given`; a replay adds no mistake; the second mistake sets `offerHelp`; the third runs a help step; round 1 reveals and a length-3 sequence shortens once and then reveals; `helpRequested` during playback applies at `yourTurn`.
  - 1.3 Property tests in `sequenceRecall.properties.test.ts`: input is closed during playback (Req 4.5); `yourTurn` always precedes the first accepted selection of an attempt (Req 4.6); a replay never changes `mistakes` (Req 7.7); `given` and `entered` never exceed the length and `given` never decreases; with a wrong-answer rate of 1.0, every round completes within `helpAfter * (L + 1)` mistakes (Req 7.6); the result depends only on the inputs and the seed.
  - 1.4 Export the recall API from `challenges/index.ts`. Extend `tests/noTimingLiterals.test.ts` to parse `sequenceRecall.ts` (only 0 and 1 allowed), and `tests/core-no-wall-clock.test.ts` already scans the directory.
  - 1.5 `packages/marrow/src/sim/player.ts`: `chooseRecall`, with a test that the rate follows the profile and that rate 1.0 never picks the expected item.
  - Mutation check, once, on the properties of 1.3: 3 to 5 mutations (for example: accept a selection in `playback`, count a replay as a mistake, skip `given` on a help step), each reported as killed or survived.
  - Verification: typecheck, lint and test pass. The mutation results are in the commit body. The package imports nothing from the app and no story word.
  - _Requirements: 4.1 to 4.12, 7.1 to 7.8, 15.1 to 15.4_

- [ ] 2. The door stop in the session machine (stop after plan)
  - 2.1 `session/stageOrder.ts`: the `gated` flag on a travel step, the `doorHall` step gated, `whisper-hall` removed from `TITLE_OF`. Tests in `stageOrder.test.ts`: the route still lists the four stages in order, and only `doorHall` is gated.
  - 2.2 `session/machine.ts`: phase `AT_DOOR`, event `doorOpened`, effect `doorReached`, with the rules of `design.md` section 2.4: arrival at a gated travel stops in `AT_DOOR`; `doorOpened` is accepted only there and with no suspension flag, starts the travel and emits `travelStarted` and `titleShown` for `hall` in one step; `AT_DOOR` adds no time; `targetsActive` is true there; `stageCompleted` is refused there; `startAt` with `whisper-hall` begins in `AT_DOOR`. Unit tests in `machine.test.ts` for each rule, and the old tests that expected the door travel to start at once are updated.
  - 2.3 Extend `machine.properties.test.ts`: `AT_DOOR` and `doorOpened` join the event alphabet; assert that `doorOpened` is accepted at most once per run, no `stageCompleted` is accepted in `AT_DOOR`, no event is accepted under a suspension flag, and exactly one transition per stage still holds.
  - 2.4 `viewOf(session)`: in `AT_DOOR` with no travel (after `startAt`), the view distance is the `from` of the gated travel (`design.md` section 7.2, gap 2). Test: the distance is 16 in both ways of reaching `AT_DOOR`.
  - 2.5 `session/startEntry.ts`: `?start=whisper-hall` goes through `startAt` and ends in `AT_DOOR`. Update `startEntry.test.ts`.
  - The hall stage is still the placeholder in this task: the door stop shows no target yet, so the game cannot finish. To keep it playable, the driver sends `doorOpened` at once on `doorReached` (one line, removed in task 3).
  - Verification: typecheck, lint and test pass. `npm run simulate -- --seed 42 --runs 50` still completes every profile.
  - _Requirements: 1.1 to 1.6 (machine part), 11.3, 11.4, 13.1_

- [ ] 3. Hall content, rules and driver (stop after plan)
  - 3.1 `stages/whisper-hall/tuning.ts`: `HALL_TUNING` with labels, `validateHallTuning`. Test in `tuning.test.ts`. `session/tuning.ts` is not changed: the hall head scale lives in `HALL_TUNING` (`design.md` section 2.6).
  - 3.2 `stages/whisper-hall/content.json` (version 2) and `content.ts` with `validateWhisperHall` and `loadWhisperHall`, with the checks of `design.md` section 4.2. `content.test.ts` through `stages/shared/contract.ts`, with the hall mutations of section 4.3.
  - 3.3 `stages/whisper-hall/rules.ts`: `createDoor`, `stepDoor`, `startHall`, `stepHall`, `echoTargetIds`, `REPLAY_TARGET_ID`, `hallLineKey`, with the rules of `design.md` section 2.5. The placeholder exports are removed (Req 11.1). Tests in `rules.test.ts`: the door opens on its target; a perfect player finishes both rounds with seed 42; round 1 has length 2 and round 2 length 3 with distinct items; `completed` is returned once.
  - 3.4 Property tests in `rules.properties.test.ts`: `litCandles` and `warmth` never decrease under random inputs, including mistakes, replays and help steps (Req 8.5); both equal their final values at `completed`; a round completed by help lights the same candles as one completed without (Req 8.6); the adversarial input finishes within the bound.
  - 3.5 `session/stageDriver.ts`: the stage kinds `hall-door` and `hall`, `HallRoles`, `GardenContent.hall`, `PlaceholderStageId` reduced to `'bloom'`; placement on `doorReached` and on the hall activation; roles by authored index; active ids; activation ids with the attempt; the gate for a held pointer; help events; the effects `echoCue`, `candlesLit`, `roomWarmed` and `recall`; `instructionKeyOf`; `drawnTargetsOf` for the door and the hall. The temporary `doorOpened` of task 2 is removed. `stages/shared/placeholderContent.ts` serves Bloom only. Update `stageDriver.test.ts`, `distinctPlacement.test.ts`, `sharedPoints.test.ts` and `stageOrder.test.ts` for the new stage kinds.
  - 3.6 Copy: the five keys of `design.md` section 2.10 in `copy/garden.ts`, `hall.target` removed, and a test in `copy.test.ts` that `hall.target` is gone and every new line has eight words or fewer.
  - 3.7 Property test `hall.placement.properties.test.ts`: over random comfort grids and reach values, every placed echo object and the replay target lie inside the reachable region at every allowed head offset; the four points are distinct; they keep the same values from placement to completion under random head offsets (Req 5.1, 5.4).
  - Verification: typecheck, lint and test pass. The game still runs from Home to the end card with a pointer: the hall is playable by tests, with the hall drawn as plain markers (the scene comes in task 6). No file of `stages/whisper-hall` mentions a placeholder.
  - _Requirements: 1.1 to 1.6, 5.1 to 5.7, 6.1 to 6.8, 7.1 to 7.8, 8.1 to 8.7, 11.1, 11.2, 11.5, 12.1 to 12.4_

- [ ] 4. Notes and the hall's sound
  - 4.1 `audio/pentatonic.ts`: `NoteName` over the C major pentatonic in two octaves, `HALL_NOTES`, `noteHz(name)` for any `NoteName`. Tests: the three hall notes are distinct and are not a lantern note in the same octave; every `NoteName` has a finite frequency.
  - 4.2 `audio/tonePlayer.ts`: `playFrequency(hz, tailMs?)` lengthens the release by `tailMs`. Tests with the fake context: the default call gives today's envelope, and a call with a tail ends later and ramps to zero at the end.
  - 4.3 `audio/gardenAudio.ts`: `playEcho(index)`, which plays `HALL_NOTES[index]` with `HALL_TUNING.echoTailMs`, is silent before `start()` and when muted, and always returns `{ echo: index }`. Tests in `gardenAudio.test.ts`.
  - Verification: typecheck, lint and test pass. The playground tones and their tests are unchanged.
  - _Requirements: 9.1, 9.2, 9.4, 9.5, 9.6_

- [ ] 5. Simulator, invariants and the shortcut
  - 5.1 `packages/marrow/src/sim/invariants.ts`: the hall invariants of `design.md` section 5 (no selection accepted during playback, candles and warmth never decrease, the four hall points constant, no target active before travel stops, the recall bound, exactly one hall completion and none in `AT_DOOR`), each with a test that a deliberate violation is reported.
  - 5.2 `dev/simulate/runSession.ts`: the door step and the hall step with the real `stepGarden`, `chooseRecall`, and the probes of section 5 (a selection during playback, and one requested replay per run).
  - 5.3 Run `npm run simulate -- --seed 42 --runs 50`. Every profile completes, with no violation, and the adversarial profile finishes both rounds through help. Report the output in the commit body.
  - 5.4 `?start=whisper-hall` in the dev shortcut test (`start.test.tsx`): it starts at the door, never requests the camera, shows "Simulated input".
  - Verification: typecheck, lint, test, and the simulate command pass.
  - _Requirements: 4.5, 7.6, 8.5, 13.1 to 13.4_

- [ ] 6. The hall scene and the doors (stop after plan)
  - 6.1 `scene/spriteSlot.ts`: the twelve new names of `design.md` section 2.8, each a plain geometric placeholder. Tests in `spriteSlot.test.ts` and `artRegistry.test.ts`: every name returns a drawable and none loads a file.
  - 6.2 `scene/hallLayers.ts`: the layer table (back wall, furniture and columns, interaction layer with `factor` equal to `TUNING.interactionFactor`, arch and drapes, haze). Test `hallLayers.test.ts`: the interaction factor, overscan on every layer, `checkDepthScaling` for the content slots, and no candle slot inside an echo slot (Req 3.4, 3.6).
  - 6.3 `stages/whisper-hall/backDoor.ts`: `entranceDoorView` and `backDoorView` with the Reduced behaviour of `design.md` section 2.7. Tests in `backDoor.test.ts`: closed in `AT_DOOR`, follows the `doorHall` travel, the back door is closed until the hall is done, opens exactly once during the reward, and in Reduced the leaf does not move while the glow rises.
  - 6.4 `scene/hallScene.ts`: the layers, the door frame and leaf, six candles with their eased light and `flicker.ts` (steady in Reduced), the warmth of the room, the three echo objects with their shape marks lit with the note's glow, and the replay target. `scene/sceneSetup.ts` line 63 is replaced: the door stop uses the exterior door scene and the hall stage uses the hall scene.
  - 6.5 `ui/GardenStage.tsx`: the hall scene, the effects to audio and scene (`echoCue` to `playEcho` and the glow), the hall head scale from `HALL_TUNING` (`design.md` section 2.6), the door and echo targets with a keyboard equivalent (focus, then Enter or Space) in simulated-input mode (Req 14.3), and the title fade at `titleShown` for `hall`. Tests: `GardenStage.hall.test.tsx` for the instruction line (`hall.door`, `hall.watch`, `hall.yourTurn`, `hall.mistake`), the glow of a note shown with audio muted, and the head scale.
  - 6.6 Stop after the plan: before this task starts, the agent lists the files and the test titles for the owner.
  - Verification: typecheck, lint, test and `npm run test:e2e` pass. The agent runs the game in simulated-input mode with `?start=whisper-hall` and reports what was seen and what was not checked (the camera path is the owner's).
  - _Requirements: 2.1 to 2.5, 3.1 to 3.7, 8.2 to 8.4, 9.3, 9.4, 9.7, 10.1 to 10.5, 14.1 to 14.4, 15.6_

- [ ] 7. End-to-end, journeys and handoff
  - 7.1 `tests/e2e/hall-level.spec.ts`: from `?start=whisper-hall` to the Bloom target, with Reduced motion and audio muted. It asserts the test ids of the door target and of the Bloom target, not their text.
  - 7.2 Update `journeys.test.ts` and `tests/e2e/garden-level.spec.ts`: the full session now stops at the hall door, and the Home-to-end-card test selects the door target and plays both rounds.
  - 7.3 Run all of: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run simulate -- --seed 42 --runs 50`. Report the real output.
  - 7.4 `docs/kiro-journal.md` and `docs/architecture.md`: the door stop, the recall primitive, and the hall. `docs/art-prompts.md` is not changed. Record in the journal the list of owner decisions of 2026-11-29 and the values to tune after play (`itemMs`, `gapMs`, `celebrateMs`, `echoTailMs`).
  - 7.5 Report to the owner: what remains for the owner to check by hand (play with a mouse and then with the camera, Reduced motion, mute, Gentle motion), and that the hall art files (prompts 31 to 40) can now be dropped in through the sprite registry.
  - Verification: all five commands pass, with their output pasted. Push only after the owner says so. After the push, check the public URL once and report.
  - _Requirements: 13.5, all_
