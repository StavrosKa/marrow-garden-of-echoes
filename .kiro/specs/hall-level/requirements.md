# Requirements: hall-level

## Introduction

Hall-level builds Level 2 of Garden of Echoes, Whisper Hall, and replaces the placeholder `whisper-hall` stage of garden-level. The player reaches the hall door at the end of journey B, opens it with a held light, steps inside, repeats two sequences of echoes (two and then three), and the back door opens to the Bloom stage, which stays a placeholder in this spec.

The spec covers:

- the content-free `sequenceRecall` primitive in `packages/marrow/src/challenges`,
- the hall door target and the hall threshold (view moves inside),
- the hall interior scene, with placeholder shapes,
- the Echo challenge: three echo objects, a replay target, two rounds, notes, candles,
- the garden threshold (back door opens, view moves out to Bloom),
- the replacement of the placeholder stage, its copy and its tests,
- the simulator profiles and `?start=whisper-hall` for this stage.

A second hall challenge (Stretch 1), final art, the themed interface, ambient particles in the hall (dust and candle motes) and Bloom itself are out of scope.

`marrow-input` and `world-view` are finished. This spec builds on their public APIs and does not change them. A gap found in them is listed in the gap section, not patched. The attention primitive of garden-level is reused as a model for style and tuning, and is not changed.

Steering references follow garden-level: "steering 7" is the session state machine and "steering 10" the invariant list, both in `interaction-invariants.md`. Other references name their file.

## Glossary

- **Echo object**: one of three glass orbs placed in the hall. It has an opaque id, its own note and its own shape mark.
- **Echo sequence**: an ordered list of echo object ids. Items are opaque to the primitive. Round 1 has length 2 and round 2 has length 3.
- **Playback**: the hall plays the sequence back as light and note, one item at a time. Input is closed.
- **Your turn**: the explicit signal that input is open. The player repeats the sequence by selecting echo objects with a completed dwell.
- **Attempt**: one pass of playback followed by the player's turn, ending in a mistake, a complete repetition, or a replay request.
- **Replay target**: a target in the scene that the player selects with a dwell to hear the sequence again. A requested replay is never a mistake.
- **Retry**: the attempt that follows a mistake.
- **Help step**: what the round does after the third mistake on one sequence: reveal the next step, or shorten the sequence (Requirement 7).
- **Candle**: one of six fixed candles in the hall. Lit candles are the progress of the level.
- **Door target**: the target in front of the hall door, selected with a dwell, which opens the door.

## Requirements

### Requirement 1: Hall door target

**User story:** As the player, when journey B stops at the hall door I open it myself, when I am ready.

#### Acceptance criteria

1. WHEN journey B has stopped in front of the hall door, THE app SHALL show one target at the centre of the stone arch among the far trees, drawn as the echo orb, with the instruction "Hold your light on the stone arch." No house and no door SHALL be in the picture yet. WHEN that target is selected, THE house SHALL stand at the arch at half the width it had among the far trees, with the door over its own door, and THE app SHALL show one door target on the door handle with the instruction "Hold your light on the door handle." (owner, 2026-12-04). The handle is a new placement.
2. THE door target SHALL be placed into a usable slot by the placement rules of garden-level Requirement 10, and selected with a completed dwell under the rules of marrow-input. This spec SHALL NOT write a new dwell reducer.
3. THE door target SHALL become active only after travel has fully stopped.
4. THE door target SHALL carry a visual cue when its dwell completes. The sound cue SHALL be optional.
5. A completed dwell on the door target SHALL open the door and start the hall threshold of Requirement 2. It SHALL NOT complete the stage.
6. THE journey B route and its path choice SHALL stay unchanged. Both path options SHALL still arrive at this door.

*Verification:* a unit test that the door target is inactive until travel stops, and that its completion starts the threshold and no stage completion.

### Requirement 2: Hall threshold (view moves inside)

**User story:** As the player, I see the door open and I move into the hall.

#### Acceptance criteria

1. THE threshold SHALL be a travel of about 3 s through the opening door, made with the same travel engine and the same rules as garden-level Requirement 2.2 to 2.4.
2. In Gentle motion, the duration SHALL be the Full duration multiplied by 1.3.
3. In Reduced motion, the threshold SHALL be a 1.5 s cross-fade into the hall, with the doorway brightening to show progress. No travel scaling SHALL occur.
4. THE title "Whisper Hall" SHALL fade in when the door has opened and SHALL fade out after about 3 s. It SHALL NEVER act as a menu.
5. THE echo objects, the replay target and the instruction line SHALL become active only after travel has fully stopped (garden-level Requirement 2.7).

*Verification:* unit tests for the duration per motion setting and for the Reduced cross-fade, and a test that the hall targets stay inactive until travel stops.

### Requirement 3: Hall interior scene

**User story:** As the player, I am inside a warm, close old hall in the same forest.

#### Acceptance criteria

1. THE scene SHALL have these layers, from far to near: back wall with windows, mid furniture and columns, the interaction layer, foreground arch or drapes, and haze, as in `art-and-motion.md`. Ambient dust and candle motes are not in this spec.
2. THE head parallax inside the hall SHALL be 60% of the forest's limits (steering "Head parallax").
3. THE scene SHALL contain the back door frame and leaf, with the doorway showing the forest in cool tones. The back door SHALL stay closed until Requirement 10 opens it.
4. THE scene SHALL contain six candle slots at fixed positions. Candles SHALL NEVER stand in a slot of an echo object or of the replay target.
5. Scene art SHALL NOT fix a target to a position, and no foreground object SHALL be drawn across a slot (`art-and-motion.md`).
6. Every layer SHALL be drawn with overscan so no edge is ever exposed.
7. In this spec every layer SHALL be a plain geometric placeholder drawn in code and requested through the sprite-slot interface (Requirement 15).

### Requirement 4: Recall primitive `sequenceRecall`

**User story:** As the developer, I can run a sequence-memory round on any content, and the primitive never needs to know what the items look like.

#### Acceptance criteria

1. THE primitive `sequenceRecall` SHALL live in `packages/marrow/src/challenges`, SHALL be pure, and SHALL import no React, DOM, PixiJS or MediaPipe code. It SHALL be exported from `marrow/challenges`.
2. Items SHALL be opaque ids. The primitive SHALL NOT read or interpret them. The sequence SHALL arrive as an input to the round, not as a result.
3. THE primitive SHALL be a reducer in the style of `stepAttention`: it takes the state, an input or null, and `dtMs`, and it returns the next state and the events of the step.
4. Playback SHALL last about 0.8 s per item plus a short gap, and SHALL start after a short lead-in.
5. WHILE the phase is playback, the primitive SHALL ignore every selection. A selection event during playback SHALL produce no state change, no mistake and no completion.
6. WHEN playback ends, THE primitive SHALL emit an explicit `yourTurn` event, and only then SHALL it accept selections. A dwell that was already held at that moment SHALL NOT count, and the player SHALL leave and re-enter the object (marrow-input re-entry rules).
7. THE primitive SHALL accept a replay request at the start of any attempt and during the player's turn. A replay SHALL restart playback of the current sequence, clear the entries of the current attempt, and SHALL NOT count as a mistake.
8. A selection that is not the next expected item SHALL be a mistake. THE primitive SHALL stop the attempt at once, emit a `mistake` event, and start a retry: playback again, then the player's turn from the first item. No progress of the level SHALL be removed (Requirement 8.5).
9. THE primitive SHALL apply the help steps of Requirement 7.
10. A complete repetition SHALL emit `roundCompleted`. A round completed with a help step SHALL be marked `byHelp`.
11. No countdown, timer or seconds count SHALL be shown in any round.
12. Every timing value and count SHALL be read from the tuning module of `packages/marrow`. No timing literal SHALL appear in the logic.

*Verification:* property tests over seeded rounds and random input streams that assert: no input is accepted during playback; `yourTurn` always precedes the first accepted selection of an attempt; a replay never adds a mistake; the item entered is judged against the expected item only; no timing literal appears in the logic (a lint rule or a grep test).

### Requirement 5: Echo objects and placement

**User story:** As the player, every echo object is within my reach, and none moves while I am playing.

#### Acceptance criteria

1. THE stage SHALL show three echo objects and one replay target at once. They SHALL be placed from the reach calibration of garden-level Requirement 10, into distinct usable slots inside the comfort region, reachable seated and with one hand. Any active wrist may serve any of them.
2. THE hall SHALL define authored candidate slots, with more slots than the four targets (steering 4).
3. WHEN placement cannot give four distinct usable slots, the app SHALL show "Retry calibration" and "Try without camera" as in garden-level Requirement 10.6.
4. Placement SHALL happen once, when the hall becomes active after the threshold. The echo objects and the replay target SHALL then keep their world positions for the whole stage, both rounds, and SHALL move on screen only through the view transform.
5. THE motor level and the cognitive level SHALL be read only at placement (garden-level Requirement 12).
6. THE replay target SHALL be selected with a completed dwell and SHALL NOT sit on top of an echo object.
7. Dwell ownership and re-entry SHALL use the existing marrow-input rules.

*Verification:* property test over random comfort grids and reach values that every placed echo object and the replay target lie inside the reachable region at every allowed head offset, and that the four positions are distinct and constant through a simulated stage.

### Requirement 6: The Echo challenge, two rounds

**User story:** As the player, I watch the hall repeat a short sequence and I repeat it back, first two echoes and then three.

#### Acceptance criteria

1. THE challenge SHALL have exactly two rounds. Round 1 SHALL use a sequence of length 2 and round 2 a sequence of length 3.
2. Each sequence SHALL be chosen from the three echo objects by a seeded generator passed in as input, with distinct items inside one sequence. The generator SHALL NOT read the environment.
3. EACH round SHALL run in this order: lead-in, the instruction "Watch." during playback, the instruction "Your turn." when input opens, then the player's repetition.
4. Selecting an echo object during the player's turn SHALL play that object's note and show its light and shape cue at once.
5. WHEN a repetition is complete, THE round SHALL end with a short celebration in which the candles of Requirement 8 are lit, and then the next round SHALL start, or the stage SHALL complete after round 2.
6. THE stage SHALL complete exactly once, after round 2, with a single completion event to the session machine. Round 1 completing SHALL NOT complete the stage.
7. WHILE a round is in playback, paused, in a tracking hold, or travelling, THE session machine SHALL accept no completion (garden-level Requirement 1.4).
8. THE instruction line SHALL show one line at a time and SHALL be exposed in the live region (garden-level Requirement 15).

### Requirement 7: Mistakes, replay and bounded help

**User story:** As the player, a mistake shows me the sequence again, and I always reach the end of the round.

#### Acceptance criteria

1. A mistake SHALL stop the attempt at once, play the hint line "Let's listen again.", and start a retry. The entries of the failed attempt SHALL be discarded. No light, candle or progress SHALL be removed.
2. After the second mistake on one sequence, the help offer "Want a hint?" SHALL appear next to "Continue with help".
3. After the third mistake on one sequence, THE round SHALL apply a help step:
   - in round 1 (length 2), it reveals the next step: the next expected item is played with its light and note and is counted as entered, and the player continues from there;
   - in round 2 (length 3), the first help step shortens the sequence by one item (the last item is dropped) and replays it; the next help step, after three more mistakes, reveals the next step.
4. A help step SHALL reset the mistake count of the sequence it acts on.
5. "Continue with help" SHALL be reachable at any time during the challenge and from Pause. It SHALL apply a help step at the next moment input is open, and SHALL NEVER interrupt a playback.
6. Every help path SHALL complete the round in a bounded number of steps. The bound SHALL be stated in the design. For a sequence of length L it is at most three mistakes per item entered, plus the one shortening step, plus L entries.
7. A requested replay (Requirement 4.7) SHALL NOT count toward the mistakes of this requirement.
8. THE help policy SHALL follow marrow-input Requirements 19.1 to 19.9. The primitive SHALL NOT add its own help timers.

*Verification:* a property test with the adversarial profile (wrong-answer rate 1.0) that asserts completion of both rounds within the bound in criterion 6, and a property test that a replay never changes the mistake count.

### Requirement 8: Candles and the warming room

**User story:** As the player, light returns to the hall as I succeed, and it never goes back.

#### Acceptance criteria

1. THE hall SHALL have six candles. Round 1 SHALL light three of them and round 2 the other three, so all six are lit when the stage completes.
2. EACH completed round SHALL also warm the room: the hall's warm palette (wall shadow, wood, plaster) SHALL move one step toward its lit state, eased over at least 300 ms.
3. Lighting SHALL be eased over at least 300 ms. In Reduced motion, candle light SHALL be steady, with no flicker.
4. In Full and Gentle motion, candle flicker SHALL vary brightness by at most 15% either way, in cycles of 1.5 s or longer.
5. A mistake, a replay, a help step and a retry SHALL NEVER reduce the number of lit candles or the warmth of the room. Progress, once revealed, never goes back.
6. A round completed with help SHALL light its candles exactly as a round completed without help.
7. The candle order SHALL be fixed and part of the hall's content.

*Verification:* a property test over random input sequences that the lit-candle count and the warmth value never decrease and that both equal their final values when the stage completes.

### Requirement 9: Notes and visual cues

**User story:** As the player, I hear a calm note for each echo and I can also see it, so I can play with the sound muted.

#### Acceptance criteria

1. EACH echo object SHALL have its own note from the pentatonic scale, distinct from the other two. The three notes SHALL be fixed in the hall's content.
2. THE hall SHALL give each note a longer, softer tail than the notes of Level 1, so it sounds like a large room. The tail SHALL be synthesized with Web Audio. No audio files SHALL be used.
3. EACH echo object SHALL have its own shape mark, drawn in code, and the mark SHALL light with the note's glow. Colour SHALL NEVER be the only signal. (Revised after the design: a "light pattern" such as a different number of pulses cannot fit one item of 0.8 s, because each rise and fall is eased over at least 300 ms. Position and shape tell the objects apart.)
4. EVERY note, in playback and in the player's turn, SHALL be paired with the light and the shape cue of its object. The sound cue SHALL be optional.
5. THE challenge SHALL be fully completable with audio muted, and by a player who cannot hear it.
6. Audio SHALL start only after an explicit user action, and mute SHALL be one click away (garden-level Requirement 18).
7. No light change SHALL strobe. Light changes SHALL be eased over at least 300 ms.

*Verification:* a test that every echo object has a distinct note and a distinct shape mark, that every note event has a visual event, and a simulator run with audio muted that completes.

### Requirement 10: Garden threshold (back door)

**User story:** As the player, after the last echo the back door opens and I step out into the garden.

#### Acceptance criteria

1. WHEN the stage completes after round 2, THE back door SHALL open on its own, with no further selection.
2. THE threshold SHALL be a travel of about 3 s through the opening back door, made with the same travel engine and rules as Requirement 2, and SHALL arrive at the Bloom stage.
3. In Reduced motion, the threshold SHALL be a 1.5 s cross-fade to Bloom, with the doorway brightening to show progress.
4. Bloom SHALL stay the placeholder stage of garden-level: one target, then the end card. This spec SHALL NOT change it.
5. THE Bloom target SHALL become active only after travel has fully stopped.

*Verification:* a test that the back door is closed until the stage completes, opens exactly once, and that the Bloom target is inactive until travel stops.

### Requirement 11: Replacing the placeholder stage

**User story:** As the developer, no trace of the placeholder hall remains, and the session still finishes.

#### Acceptance criteria

1. THE placeholder content of `stages/whisper-hall` (`content.json` with its single hall lantern slot), the use of `placeholderRule` in `rules.ts`, and the copy key `hall.target` SHALL be removed.
2. THE tests and journeys that depend on the placeholder (`content.test.ts`, `rules.test.ts`, `journeys.test.ts`, `stageOrder.test.ts`, the garden-level Playwright test) SHALL be updated, and the session SHALL still run Home to the end card.
3. THE stage id `whisper-hall` and the stage order `lantern-glade`, `whisper-glade`, `whisper-hall`, `bloom` SHALL stay unchanged.
4. THE session machine SHALL still make exactly one transition for the stage. The sub-steps of this stage (at the door, threshold, rounds, back door) SHALL be internal to the stage, or an extension that keeps the single-transition rule, as decided in the design.
5. THE title key `title.hall` SHALL stay. Its fade-in moment moves to the door opening (Requirement 2.4).

### Requirement 12: Copy and wording

**User story:** As the player, every new line is calm, short and in the same tone as the rest of the game.

#### Acceptance criteria

1. All player-facing text SHALL live in `apps/garden-of-echoes/src/copy`. Every line SHALL follow garden-level Requirement 14: English, present tense, about eight words or fewer, one instruction at a time, no banned word, no therapy claim.
2. The copy below is the draft for review. Lines are final only after the owner approves them.

| Key | Draft text |
|---|---|
| `hall.arch` | Hold your light on the stone arch. |
| `hall.door` | Hold your light on the door handle. |
| `hall.watch` | Watch. |
| `hall.yourTurn` | Your turn. |
| `hall.replay` | Listen again. |
| `hall.mistake` | Let's listen again. |
| `hall.keys` | Hall targets |
| `hall.keyArch` | The arch |
| `hall.keyDoor` | The handle |
| `hall.keyEchoFirst` | First echo |
| `hall.keyEchoSecond` | Second echo |
| `hall.keyEchoThird` | Third echo |

3. THE existing keys `help.offer` ("Want a hint?"), `help.continue` ("Continue with help") and `title.hall` ("Whisper Hall") SHALL be reused. `hall.target` SHALL be removed (Requirement 11.1).
4. THE copy test of garden-level SHALL cover the new keys.

### Requirement 13: Simulator, shortcut and tests

**User story:** As the tester, I can run and check this stage without a camera.

#### Acceptance criteria

1. `?start=whisper-hall` SHALL start the session at the hall door target, in simulated-input mode with the full frame as reach, with the "Simulated input" label, and without requesting the camera. The threshold, both rounds and the back door SHALL therefore all run from it.
2. THE simulator of garden-level SHALL run this stage for every synthetic profile. Wrong answers SHALL select a wrong echo object at the profile's rate.
3. THE adversarial profile SHALL finish both rounds through help in a bounded number of steps.
4. THE output of `npm run simulate` SHALL keep the format of garden-level Requirement 19.4. Any invariant violation or run that does not complete SHALL give a non-zero exit code.
5. A Playwright test SHALL go from `?start=whisper-hall` to the Bloom target with Reduced motion and audio muted. It SHALL NOT need a camera.

### Requirement 14: Motion, privacy and accessibility

**User story:** As the player, the hall follows the same comfort and privacy rules as the forest.

#### Acceptance criteria

1. THE motion setting SHALL be Full, Gentle or Reduced as in garden-level Requirement 17, and a change SHALL apply within one frame.
2. Nothing in this spec SHALL add a network origin or store video frames or pose traces. The CSP SHALL keep `connect-src 'self'`.
3. EVERY control SHALL be a real DOM element with a visible focus ring and an accessible name, and nothing essential SHALL exist only inside the canvas. The replay target, the door target and the echo objects SHALL have a keyboard equivalent (focus, then Enter or Space) in simulated-input mode.
4. THE play area SHALL keep `touch-action: none`.

### Requirement 15: Architecture, dependencies and placeholder art

**User story:** As the developer, the logic stays pure and testable, and replacing the placeholders with final art needs no logic change.

#### Acceptance criteria

1. Logic under `packages/marrow/src/challenges` and the pure rules of the stage SHALL import no React, PixiJS, DOM or MediaPipe code.
2. Logic SHALL NOT call `Date.now()`, `performance.now()` or `setTimeout`. Time SHALL arrive as `dtMs`.
3. NOTHING in `packages/` SHALL mention the hall, echoes, candles or any story content. The echo, candle and door names belong in the app.
4. Every tunable value SHALL live in a typed tuning module of the package that owns it and SHALL be validated at startup.
5. No new dependency SHALL be added. The public APIs of `marrow-input` and `world-view` SHALL NOT change.
6. THE agent SHALL create no images. Where a sprite is needed (echo orbs and swirls, candles, doors, hall layers), a plain geometric placeholder SHALL be drawn in code and requested through the sprite-slot interface by a stable name (`echo-orb`, `echo-swirl`, `candle-unlit`, `candle-lit`, `hall-wall`, `hall-columns`, `hall-furniture`, `hall-arch`, `hall-drape-left`, `hall-drape-right`, `hall-backdoor-frame`, `hall-backdoor-leaf`). Replacing a placeholder with a file SHALL change only the slot's source.
7. Throwaway files SHALL go under `.scratch/`.

## Acceptance tests

### Property and simulation tests

| Check | Test | Requirements |
|---|---|---|
| Input is closed during playback | Property test over seeded rounds and random input streams | 4 |
| Every help path completes in a bounded number of steps | Property test with the adversarial profile, both rounds | 7, 13 |
| Echo objects and the replay target do not move during a round except through the view transform | Property test over a simulated stage with random head offsets | 5 |
| Targets lie inside the comfort region at every allowed head offset | Property test over random comfort grids and reach values | 5 |
| Candles and warmth never decrease | Property test over random input sequences | 8 |
| Exactly one stage transition, and none under any suspension flag | Property test over random event sequences (extends garden-level) | 6, 11 |
| Every note has a distinct visual cue; muted run completes | Unit test and simulator run | 9, 13 |
| Simulation with every profile | `npm run simulate` | 13 |

### Playwright

One test SHALL go from `?start=whisper-hall` to the Bloom target in simulated-input mode, with Reduced motion set and audio muted. It SHALL assert the test ids of the door target and of the Bloom target, not their text.

### Other checks

- Test that no timing literal appears in the recall logic (Requirement 4.12).
- Test that the copy contains no banned word and each new line has eight words or fewer (Requirement 12).
- Test that no placeholder content remains (Requirement 11.1).
- `npm run typecheck`, `npm run lint` and `npm test` pass. The results are reported with their output.

## Tuning values introduced by this spec

Proposed starting values, in the tuning module of the package that owns them. The owner tunes them after play.

| Value | Full | Gentle | Owner |
|---|---|---|---|
| Playback time per item | 0.8 s | 1.0 s | recall (`marrow`) |
| Gap between items | 0.3 s | 0.4 s | recall (`marrow`) |
| Lead-in before playback | 0.6 s | 0.8 s | recall (`marrow`) |
| Round lengths | 2, 3 | 2, 3 | hall content (app) |
| Help offer after mistakes | 2 | 2 | recall (`marrow`) |
| Help step after mistakes | 3 | 3 | recall (`marrow`) |
| Candles per round | 3 | 3 | hall content (app) |
| Synthetic wrong-answer rates | per profile, garden-level Requirement 19 | same | simulator (`marrow`) |

Reduced motion uses the Gentle values. Threshold durations and the hall parallax come from steering and are not repeated here.

## Gap list: marrow-input, world-view and garden-level

Listed, not patched.

1. **Stage sub-steps in the session machine.** Garden-level treats a stage as one PLAYING span between two travels. This stage has a door target before its threshold and a back-door threshold after its last round. Requirement 11.4 allows the design to keep these inside the stage or to extend the machine, as long as the single-transition rule of steering 7 holds. The design must choose and justify.

## Owner confirmation

Decided by the owner on 2026-11-29:

1. A wrong choice stops the attempt at once and offers replay (Requirement 4.8, 7.1).
2. The player asks for replay with a target in the scene, and the hall also replays on its own after a mistake (Requirement 4.7, 5.6).
3. The hall door opens with a dwell on a door target, and the back door opens on its own (Requirements 1 and 10).
4. Three candles per round, six in total (Requirement 8.1).

Proposed by the agent, to be approved or changed:

5. Sequences use distinct items (Requirement 6.2).
6. Help after the third mistake: reveal the next step in round 1; shorten once, then reveal, in round 2 (Requirement 7.3).
7. Placement happens once at the hall entrance and is not repeated for round 2 (Requirement 5.4).
8. The back door is closed, with the cool forest glow in the doorway, until the stage completes (Requirement 3.3).
9. `?start=whisper-hall` starts at the door target, not inside (Requirement 13.1).
10. The five new copy lines of Requirement 12.
