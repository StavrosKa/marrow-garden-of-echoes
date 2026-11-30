# Implementation plan: bloom-garden

> Written with Claude Code (Opus 5.5), not Kiro (see `requirements.md`). Requirement numbers refer to `requirements.md`, section numbers to `design.md`.

Rules: one commit per task, with a journal entry naming the tool (Claude Code, Opus 5.5), and push after each one. `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:e2e` run one after another before each commit. Throwaway files go in `.scratch/`. Files are written with the editor tools only. Tasks marked "stop after plan" list their files and test titles for the owner before any code. Every task leaves the game playable from Home to Bloom.

- [x] 1. (0cc1004) The pure core: strokes, simplification, plants
  - 1.1 `stages/bloom/garden.ts` (types, `COLOUR_CYCLE`, quantisation) and `stages/bloom/tuning.ts` (`BLOOM_TUNING`, section 10, with a validation test).
  - 1.2 `recorder.ts` (section 3.1). Property test: no stroke across an invalid frame or a close, no point outside 0..1, the raw cap closes the stroke. Mutations 3 to 5 for the gap property.
  - 1.3 `simplify.ts` (section 3.2). Property tests: at most 128 points for any length, first and last kept, result of fewer than 2 points dropped.
  - 1.4 `plant.ts` (section 4). Property tests: deterministic for the same input, every part inside the area plus margin; unit tests for a short stem (no leaves) and close ends (one bloom).
  - Verification: typecheck, lint, test. Nothing in the game changes yet.
  - _Requirements: 3.3, 3.6, 3.7, 4.1 to 4.6, 5.2, 5.3_

- [x] 2. Saving and loading
  - 2.1 `saveFormat.ts` (section 5.1): `encodeGarden`, `decodeGarden`. Property tests: round trip equals for arbitrary valid gardens, and the plants grown from both are equal; arbitrary strings, arbitrary JSON and single mutations of a valid save never throw and give a whole garden or null. Mutations 3 to 5 for the round trip.
  - 2.2 `gardenStore.ts` (section 5.2): the port, `browserGardenStore`, `loadGarden`, `saveGarden` with read-back. Tests with an in-memory store and stores that throw on read, on write, or read back another value.
  - Verification: typecheck, lint, test.
  - _Requirements: 6.1 to 6.6_

- [x] 3. The Bloom rule and the session states (stop after plan)
  - 3.1 `stages/bloom/rules.ts` (section 6): modes, drawing wrist, active controls, undo, reset confirmation, the full garden, seeds and colours, growth times. Property test: with two arbitrary wrists, every stroke point comes from the drawing wrist. Unit tests: undo steps the colour cycle back, `resetKeep` changes nothing, `resetClear` empties, 20 strokes end drawing.
  - 3.2 `session/machine.ts` (section 7.1): `gardenSaved`, `SAVED` keeps `bloom`, `stageCompleted` refused in Bloom, `targetsActive` in `SAVED`, `endCardShown` removed. Update `machine.test.ts` and `machine.properties.test.ts`.
  - Verification: typecheck, lint, test.
  - _Requirements: 2.1 to 2.5, 5.1, 5.4 to 5.6, 7.1 to 7.4, 7.6_

- [x] 4. The stage in the driver
  - 4.1 `stages/bloom/content.json` and `content.ts` (section 7.4): area candidates and control slots, with a validation test. Remove `stages/shared/placeholderRule.ts` and `placeholderContent.ts` and their uses.
  - 4.2 `session/stageDriver.ts` (section 7.2, 7.3): the `bloom` stage kind, placement of area and controls, hit areas, selections with their wrist, the garden point of the drawing wrist, `keyControls`, `gardenSaved`, the view lock during a stroke, `instructionKeyOf`, `drawnTargetsOf`. `GardenEnv.garden`.
  - 4.3 `copy/garden.ts` (section 9), with the banned-word test.
  - Tests: `bloomPlacement.test.ts` (reachable for every head offset, no overlap, inactive before travel stops), the held interaction head during a stroke in `stageDriver.test.ts`, and the updates of design section 12.5.
  - Verification: typecheck, lint, test. The game reaches Bloom; the controls are plain markers until task 5.
  - _Requirements: 1.1, 1.5 to 1.8, 2.3, 2.6, 3.1, 3.2, 3.4, 3.5, 10.3_

- [x] 5. The Bloom scene and the UI (stop after plan)
  - 5.1 `scene/spriteSlot.ts` and the registry: `bloom-backdrop`, `bloom-ground` placeholders. `scene/bloomLayers.ts` (section 8.1) with its layer test.
  - 5.2 `ui/BloomLayer.tsx` (section 8.2): area patch, plants with growth (Full, Gentle, Reduced), open stroke, test hooks. Component tests for growth by motion level.
  - 5.3 `ui/GardenStage.tsx`: the Bloom scene, the overlay, the save flow (section 8.4) with `aria-live`, the control shape marks, keyboard controls and the Stop/Finish button (section 8.3), "Draw a line" if the owner approves it. Remove `EndCard`.
  - Verification: typecheck, lint, test, test:e2e. The agent plays `?start=bloom` with the mouse and reports what was seen. Then the owner checks with the mouse and with the camera.
  - _Requirements: 1.2 to 1.4, 2.7, 3.8, 4.7, 6.2, 6.3, 6.7, 7.5, 10.1, 10.2, 10.4 to 10.7_

- [x] 6. The saved garden on Home (cut first if late)
  - 6.1 `ui/GardenPreview.tsx`, `ui/Home.tsx`, `ui/App.tsx` (section 8.5): load once at start, the two actions, "Visit my garden" through setup to `startAt: bloom`.
  - Tests: `Home.test.tsx` with and without a garden; `start.test.tsx` for the visit path.
  - Verification: typecheck, lint, test, test:e2e.
  - _Requirements: 8.1 to 8.5_

- [x] 7. Simulator, end-to-end and handoff (the end-to-end gate with the owner is open)
  - 7.1 `dev/simulate/runSession.ts` and `dev/simulate/bloomInvariants.ts`: synthetic strokes with gaps and two wrists for every profile, the invariants of Req 3 and 6, each with a test that a deliberate violation is reported. Run `npm run simulate -- --seed 42 --runs 50` and paste the output in the commit body.
  - 7.2 `?start=bloom` loads the saved garden (Req 9.1), in `start.test.tsx`. It also starts at the garden door arrival (travel 18, the `to` of `doorGarden`), not at travel 0, so the shortcut shows Bloom at depth scale 1 as the real route does (owner decision of 2026-11-30; `travelDistanceOf` in `session/machine.ts`, with a machine test).
  - 7.3 `tests/e2e/bloom-garden.spec.ts`: from `?start=bloom`, draw with the pointer, save, reload, the same plant by its test hooks; Reduced motion, muted. Update `garden-level.spec.ts` and `hall-level.spec.ts` to end at the Bloom stage.
  - 7.4 `docs/kiro-journal.md` and `docs/architecture.md`.
  - Verification: all four gates and the simulate command, with real output. Then the **end-to-end gate** with the owner: Home -> ... -> Bloom -> save -> reload -> the same plant, on the public URL, with the mouse and then with the camera.
  - _Requirements: 9.1 to 9.5, all_
