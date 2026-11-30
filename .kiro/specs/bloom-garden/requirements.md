# Requirements: bloom-garden

> Written with Claude Code (Opus 5.5), not Kiro: the project's Kiro credits ran out on 2026-11-29 (see `docs/kiro-journal.md`). It follows the format of the Kiro specs in this folder. Base: Prompt 5A in `kiro-playbook.md`, section 6, and the owner's answers of 2026-11-30.

## Introduction

Bloom-garden builds the finale of Garden of Echoes and replaces the placeholder `bloom` stage of garden-level. The player steps out of the hall's back door into the garden, which is fully coloured. They draw in the air, each stroke grows into a plant, and they save the garden in this browser. The garden stays open after saving. On a later visit Home shows the saved plants.

The spec covers:

- the Bloom stage: the drawing area, its controls and their keyboard equivalents,
- drawing with one wrist, the view lock during a stroke, and the stroke rules,
- plant generation, a pure and deterministic function,
- the limits, undo and reset,
- saving and loading in `localStorage`,
- the saved garden on Home ("Visit my garden" and "Start a new journey"),
- the session states `BLOOM` and `SAVED`,
- the simulator profile, `?start=bloom`, and the Playwright test.

Out of scope: recognition of what was drawn (`product.md`, out of scope), a colour picker, sharing or exporting a garden, more than one saved garden, final Bloom art beyond loading `bloom-backdrop` and `bloom-ground` through the registry when they exist, and the themed interface pass (art-and-theme task 2).

`marrow-input` and `world-view` are finished. This spec builds on their public APIs and does not change them. A gap found in them is listed in the gap section of the design, not patched.

Steering references follow garden-level: "steering 7" is the session state machine, "steering 8" the view and the view lock, and "steering 10" the invariant list, all in `interaction-invariants.md`. Other references name their file.

## Owner decisions (2026-11-30)

1. **Stroke start and end.** A dwell on Draw arms drawing. A stroke starts when the drawing wrist enters the drawing area, and it closes when the wrist leaves the area or tracking is lost. The controls sit outside the area, so reaching for one closes the stroke. Stop/Finish ends drawing mode. With the mouse it works the same way, by hover.
2. **Drawing hand.** The wrist that completed the dwell on Draw is the drawing wrist until drawing mode ends.
3. **Colour.** Each new stroke takes the next colour of a fixed cycle from the palette. There are no colour controls.
4. **Save.** A large "Save my garden" control (dwell and keyboard). After "Saved" the player stays in the garden, may draw more and save again.

## Glossary

- **Garden**: the saved or unsaved set of plants of this browser. At most one garden exists.
- **Drawing area**: an authored rectangle on the interaction layer of the Bloom stage, inside the reachable region. Strokes exist only inside it.
- **Garden coordinates**: x and y in 0..1 across the drawing area, origin top-left. Stroke points are stored in them.
- **Drawing mode**: the state between a dwell on Draw and Stop/Finish. Only in drawing mode can a stroke start.
- **Drawing wrist**: the wrist that selected Draw (decision 2).
- **Stroke**: an ordered list of points from one continuous stay of the drawing wrist inside the drawing area.
- **Plant**: the stem, leaves and blooms grown from one stroke, its seed and its colour.
- **Control**: a target of the Bloom stage outside the drawing area: Draw, Stop/Finish, Undo, Reset, Save my garden, and the two answers of the reset confirmation. Each control is selected by dwell and has a keyboard equivalent.

## Requirement 1: Entering Bloom

**User story:** As the player, I step out of the hall into a garden in full colour, and I can see at once where to draw.

#### Acceptance Criteria

1. WHEN the garden threshold of hall-level arrives at `bloom`, THE session SHALL be in `BLOOM` with the stage `bloom` active (steering 7).
2. THE Bloom scene SHALL be fully coloured: no grey version is drawn and all seven base colours of `art-and-motion.md` are on screen.
3. THE scene SHALL load `bloom-backdrop` and `bloom-ground` through the sprite registry. Until they exist, or if they fail, it SHALL draw placeholders and never stop the game (art-and-theme Req 3.2).
4. THE drawing area SHALL be shown in the world as a softly lit patch of ground, not as a plain rectangle.
5. THE drawing area and every control SHALL lie inside the reachable region of at least one active wrist for every allowed head offset (steering 4, steering 10.2). Controls SHALL never overlap the drawing area.
6. IF the drawing area cannot be placed inside the reachable region, THEN THE stage SHALL use the largest authored fallback area that fits, and IF none fits, THEN it SHALL show "Retry calibration" and "Try without camera" as garden-level does (steering 4).
7. THE controls SHALL become active only after the threshold travel has fully stopped (steering 7).
8. THE instruction line SHALL say what to do now, one line at a time, in the wording rules of `accessibility-and-copy.md`.

*Verification:* a test that the area and the controls are inside the reachable region for every allowed head offset and never overlap; a test that no control is active before travel stops.

## Requirement 2: Drawing mode and the drawing wrist

**User story:** As the player, I choose to draw with a held light, and only the hand I chose draws.

#### Acceptance Criteria

1. A dwell on Draw SHALL start drawing mode. THE wrist named in that dwell's selection SHALL become the drawing wrist (decision 2).
2. WHILE in drawing mode, Draw SHALL be replaced by Stop/Finish in the same place. A selection of Stop/Finish, by dwell or keyboard, SHALL end drawing mode and close any open stroke.
3. WHILE in drawing mode, the other wrist SHALL never add points, even when it is inside the drawing area.
4. WHILE in drawing mode, the other controls (Undo, Reset, Save my garden) SHALL stay selectable by either wrist. Selecting one SHALL close any open stroke first.
5. Drawing mode SHALL end on Pause, on a tracking hold, and when the session leaves the stage. It SHALL NOT end when only the head is lost.
6. In simulated-input mode the pointer SHALL be the drawing wrist.
7. Stop/Finish SHALL also work by keyboard: it is a real, focusable DOM button, and `Enter` or `Space` activates it (`accessibility-and-copy.md`).

*Verification:* a property test that a stroke contains only positions of the drawing wrist for arbitrary two-wrist input.

## Requirement 3: Strokes

**User story:** As the player, I draw where my hand goes, and a line never jumps across a gap.

#### Acceptance Criteria

1. WHILE in drawing mode, WHEN the drawing wrist is valid and inside the drawing area, a stroke SHALL be open, and its position SHALL be added to it.
2. A stroke SHALL close WHEN the drawing wrist leaves the drawing area, WHEN it is not valid in a frame, WHEN Pause or a tracking hold starts, or WHEN drawing mode ends (decision 1).
3. A new stroke SHALL never connect to the previous one. No point SHALL be added for a frame in which the drawing wrist was invalid (steering 10.7).
4. Points SHALL be stored in garden coordinates, converted from screen with the one `screenToWorld` of world-view, using the interaction layer's head offset of that frame.
5. WHILE a stroke is open, the interaction layer's head offset SHALL be held at its value when the stroke began, and it SHALL ease back when the stroke closes. Decorative layers SHALL keep their parallax (steering 8, view lock).
6. A point closer than a tuned minimum distance to the previous point of its stroke SHALL NOT be added.
7. A closed stroke SHALL be simplified to at most 128 points (Requirement 5). A stroke with fewer than 2 points after simplification SHALL be dropped and grow nothing.
8. WHILE a stroke is open, its line SHALL be drawn as it grows, in its colour, so the player sees where the light goes.

*Verification:* property tests for arbitrary input with gaps: no stroke spans a frame with an invalid drawing wrist, no stroke contains a point outside the drawing area, and two strokes never share a segment across a close.

## Requirement 4: Plant generation

**User story:** As the player, every line I draw grows into a plant, and the same garden always grows the same way.

#### Acceptance Criteria

1. Plant generation SHALL be a pure function of the simplified stroke points, a seed and a colour. It SHALL import nothing from React, PixiJS, the DOM or MediaPipe (`tech.md`, rule 1).
2. THE same points, seed and colour SHALL always give the same plant.
3. A plant SHALL be a stem along the stroke, leaves along the stem, and a bloom at each end of the stroke. It SHALL NOT depend on what the stroke looks like as a picture: there is no recognition.
4. Every part of a plant SHALL lie inside the drawing area extended by a tuned margin.
5. THE seed of a stroke SHALL come from the session's seeded generator, and it SHALL be stored with the stroke.
6. THE colour of each new stroke SHALL be the next one of a fixed cycle of palette colours, starting again after the last one (decision 3). Undo SHALL also take back that step of the cycle.
7. A plant SHALL grow in over a short time on the session clock when its stroke closes. In Reduced motion it SHALL fade in instead. A reload SHALL show plants fully grown.

*Verification:* a property test that generation is deterministic and stays inside the bounds for arbitrary valid strokes, seeds and colours.

## Requirement 5: Limits, undo and reset

**User story:** As the player, I can take back my last line or start the garden over, and the garden never grows past what the game can hold.

#### Acceptance Criteria

1. A garden SHALL hold at most 20 strokes. WHEN it holds 20, Draw SHALL be inactive, an open stroke SHALL close, and the instruction line SHALL say the garden is full, in calm words.
2. Simplification SHALL keep the first and last points of a stroke, and its result SHALL have at most 128 points for any input length.
3. An open stroke SHALL also close at a tuned number of raw points, so memory stays bounded.
4. Undo SHALL remove the last plant. With no plants it SHALL be inactive.
5. Reset SHALL ask once, in plain words, with two answers (keep the garden or clear it). Only the clearing answer SHALL remove every plant (`accessibility-and-copy.md`).
6. Undo and Reset SHALL change the garden in this session only. The saved garden SHALL change only on the next save.

*Verification:* property tests that simplification respects the limits and keeps the ends; unit tests for undo, the full garden and the reset confirmation.

## Requirement 6: Saving

**User story:** As the player, I save my garden in this browser and I am told it is saved only when it truly is.

#### Acceptance Criteria

1. "Save my garden" SHALL write the garden to `localStorage` under one key, as a versioned schema with the normalized points, the seed and the colour of each stroke.
2. "Saved" SHALL be shown only after the write has succeeded and the value read back equals the value written (`accessibility-and-copy.md`).
3. IF the write throws, or the read-back differs, THEN the garden SHALL stay in this session and the line "Your garden couldn't be saved on this browser. It stays here until you leave." SHALL be shown. Nothing SHALL throw to the player.
4. THE saved value SHALL hold no camera data, no pose traces, no timings and no calibration: only the schema version and, per stroke, points, seed and colour (steering 3, `accessibility-and-copy.md`).
5. Loading SHALL accept only a value of a known version that passes full validation. A value that is not valid JSON, of an unknown version, or with any invalid part SHALL be ignored as a whole: the game SHALL start with an empty garden and never a partial one, and it SHALL never throw.
6. Save then load then generate SHALL give the same plants as before saving.
7. After a successful save the player SHALL stay in the garden. Drawing, undo, reset and saving again SHALL stay available (decision 4).

*Verification:* property tests that save -> load -> generate equals the original plants for arbitrary valid gardens, and that arbitrary strings, arbitrary JSON and mutated valid saves never throw and give either the whole garden or an empty one.

## Requirement 7: Session states

**User story:** As the game, I keep the single-transition rule while the garden stays open after saving.

#### Acceptance Criteria

1. THE session SHALL enter `BLOOM` once, on arriving at the `bloom` stage (steering 7).
2. THE first successful save SHALL move the session from `BLOOM` to `SAVED` exactly once. A later save SHALL stay in `SAVED`.
3. In `SAVED`, the stage `bloom` SHALL stay active, and its controls and drawing SHALL work as in `BLOOM`.
4. A failed save SHALL NOT change the session state.
5. THE end card of the placeholder session SHALL be removed. Leaving the garden SHALL be through Pause and Exit, as from any stage.
6. Pause, a tracking hold and a hidden tab SHALL freeze plant growth and close any open stroke. No stroke SHALL be open while a suspension flag is set (steering 7).

*Verification:* machine tests: one transition into `BLOOM`, one into `SAVED`, a failed save changes nothing, and no stroke is open during any suspension.

## Requirement 8: The saved garden on Home

**User story:** As a returning player, I see my garden from Home, and I can visit it or start the journey again without losing it.

#### Acceptance Criteria

1. WHEN a valid saved garden exists, Home SHALL show its plants and the two actions "Visit my garden" and "Start a new journey" as real DOM buttons.
2. "Visit my garden" SHALL go through setup and calibration as any session does (`product.md`, a returning player calibrates again), and then start at the `bloom` stage with the saved plants.
3. "Start a new journey" SHALL play both levels from the start, including the colour reveal, and the saved plants SHALL be in Bloom when the player arrives.
4. WHEN no valid saved garden exists, Home SHALL be as today.
5. THE camera choice of Home ("Try without camera") SHALL stay available on both paths.

This requirement is the first to be cut if time runs short (`kiro-playbook.md`, section 13).

*Verification:* component tests for Home with and without a saved garden; a Playwright test that a reload after saving shows the garden on Home.

## Requirement 9: Simulator, shortcut and end-to-end

**User story:** As the developer, I can reach Bloom quickly and check that the whole journey still ends in a saved garden.

#### Acceptance Criteria

1. `?start=bloom` SHALL start at the Bloom stage in simulated-input mode with the full frame as reach and the "Simulated input" label, without requesting the camera, and with the saved garden loaded if one exists.
2. THE simulator SHALL play Bloom with synthetic strokes for every profile, including tracking gaps during a stroke and two active wrists, and SHALL check the invariants of Requirements 3 and 6.
3. A Playwright test SHALL go from `?start=bloom`, draw with the pointer, save, reload, and see the same plant (the same plant ids and points in the test hooks, not a screenshot). It SHALL run with Reduced motion and audio muted, and SHALL NOT need a camera.
4. THE garden-level and hall-level Playwright tests that end at the Bloom target or the end card SHALL be updated to end at the Bloom stage.
5. THE whole session SHALL run in simulated-input mode from Home to a saved garden (steering 10.8).

## Requirement 10: Accessibility, motion and copy

**User story:** As any player, I can finish Bloom seated, with one hand, muted, in Reduced motion, or with a keyboard.

#### Acceptance Criteria

1. Every control SHALL have a keyboard equivalent in simulated-input mode, in the pattern of hall-level Req 14.3: a focusable button, and holding `Enter` or `Space` on it holds the pointer on the control.
2. With the keyboard alone the player SHALL be able to reach a saved garden: a keyboard stroke draws a short seeded line inside the area, so Bloom is completable without a pointer.
3. All new player-facing text SHALL be in `copy/garden.ts`, at most about eight words per instruction, and SHALL pass the banned-word test.
4. In Reduced motion: no head parallax and plants fade in instead of growing. In Gentle: growth time x1.3 (steering 8). Plants do not sway in this spec; sway belongs to ambient motion (art-and-theme task 3).
5. Colour SHALL never be the only signal: the drawing area has an outline and the open stroke a visible line, apart from their colours.
6. "Saved" and the storage message SHALL also be announced in the `aria-live` region.
7. A sound MAY mark a plant's growth and the save. Every sound SHALL have a visual equivalent, and nothing SHALL depend on audio.
