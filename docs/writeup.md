# Garden of Echoes

An entry for Kiroween 2026, Costume Contest category.

Play it in the browser: https://stavroska.github.io/marrow-garden-of-echoes/

The code is public at https://github.com/StavrosKa/marrow-garden-of-echoes under the MIT licence.

## Inspiration

Most webcam games ask the player to stand, jump or use both arms. Garden of Echoes is made for people who play seated, with one usable hand, or with a small comfortable range of movement. At the start the game measures how far the player can comfortably reach, and it places every target inside that range.

The pointer is a will-o'-the-wisp that follows the hand, and the hold progress fills a ring of flame around the lantern.

## What it does

Garden of Echoes is one continuous journey in one browser page. There is no level menu.

Lantern Glade is the first stage. The player calibrates reach, then holds a hand over lanterns until each one lights. Whisper Glade follows, with friendly spirits to attend to. Before the path to the hall, the player picks one of two paths, one lit by fireflies and one by candles.

Whisper Hall is the second level. The hall plays a short sequence of echo notes and lights, and the player repeats it. There are two rounds, of two and three echoes. Then a back door opens onto Bloom, the last stage. In Bloom the player draws plants in the air, and the garden is saved in the browser. The saved garden appears on the home page on the next visit.

The player can use a webcam for hands and head, or a mouse or touch pointer, which the game labels "Simulated input". Whisper Hall also has a keyboard route: Enter or Space holds the pointer on the focused target. Home and Pause have a Full screen button. Video is processed on the device and is never stored or sent. The game is made for a laptop or desktop with a webcam. On a phone the page opens, but the layout is not adapted and it has not been tested on a real device.

## How we built it

The repository is an npm workspace with two packages and one app. `packages/marrow` is the input engine. It has no game content, so it can be tested without the game. `packages/world-view` draws the 2.5D scene with PixiJS. `apps/garden-of-echoes` is the game itself: its stages, travel between them, art, audio and the saved garden.

The pure logic (dwell, calibration, placement, the session state machine and plant generation) imports nothing from React, PixiJS, the DOM or MediaPipe. The steering rules require this, and the repository has a dependency-graph test for it.

### How Kiro was used

Kiro IDE ran from the first steering file on 2026-11-15 until the Kiroween credits ran out on 2026-11-29.

Kiro wrote three specs: marrow-input, world-view and garden-level. Each has requirements with numbered acceptance criteria in EARS form, a design, and a task list. Their task lists have 55, 8 and 57 ticked checkboxes, and none open.

Seven steering files in `.kiro/steering` set the product, the structure, the technology, the interaction rules, the performance budget, the art and motion rules, and the accessibility and copy rules. Before the first line of code, Kiro found 13 ambiguities in the steering. Each one was settled in the steering text (journal entry of 2026-11-15).

Property-based tests use fast-check. Each invariant in `interaction-invariants.md` has a named test. When a property fails, its seed becomes a regression test, and the bug goes into `docs/bugs-found.md` with the seed, what broke and the fix commit. The file has five entries.

The steering says to stop and ask when a requirement conflicts with the steering or is ambiguous. The journal records these stops, and it records the plans that the owner approved before any code was written.

Models and credits. Opus 5.5 wrote the requirements, design and tasks for marrow-input, and the first placement tasks, from 2026-11-15 to 2026-11-17. Sonnet 5.5 took the next tasks and the world-view spec, from 2026-11-17 to 2026-11-19. Claude Haiku 5.5 (Medium) did the rest of the Kiro work, from 2026-11-19 to garden-level task 13. The Kiroween allowance was 4,000 credits, and the Kiro account page showed 3,965.65 used on 2026-12-02. The journal does not record credits per task.

What worked. The property tests found boundary bugs that example tests had missed, and each one got a named regression test. Each sub-task went in as one commit, after typecheck, lint and tests passed. Haiku kept the same gates through garden-level task 13.

What did not work. The one-hand placement tests used a fixture with a gain of 1 and four usable slots. That fixture never produced the case a one-handed player hits, so the tests passed while the game failed for that player. The owner found it on a camera.

After 2026-11-29, Claude Code wrote the rest. It wrote the art-and-theme, hall-level and bloom-garden specs, their code, and the final fixes, under the same rules: spec before code, one commit per sub-task, and the gates before each commit. Its journal entries name the tool, and its commits carry a `Co-Authored-By: Claude` trailer. The owner made all 41 art files with Higgsfield, and the game derives their grey versions in code.

All the code in this repository was written after the first commit on 2026-11-15. The libraries, the fonts and the MediaPipe model come from other people and are listed with their licences in docs/licenses.md.

## Challenges we ran into

Cover plateau. During a travel, the cover had to be exactly 1 on the step where the motion setting changes. A property test with seed 774323422 showed that a paused step could still move the cover. The formula gives less than 1 past the midpoint of the journey, so the forced value on the switch step and the slope rule (requirements 8.4 and 8.12) could not both hold. The fix turns the formula into a plateau, so the switch step needs no forced value. Named regression tests cover it.

Camera rate and the comfort grid. In a backlit room the owner's camera delivered 4 to 7 frames a second, and one inference took 50 to 60 ms (probe of 2026-11-18). At a 32 by 24 grid, most cells collected 1 to 3 samples, and a cell needs 4 samples to count as reachable. The grid became 16 by 12 on 2026-11-22, after the second camera check.

Placement inside the player's reach. A disc whose extreme point sits exactly on the edge of an invalid cell could be accepted, because the two side distances differed by one unit in the last place of the floating-point number. This showed up at seed 29, input 340. The fix compares the four extreme points of the disc. A one-hand reach usually covers only one or two usable slots. With fewer than four slots, the stage reuses them, so two lanterns can sit on one point, and a hand that leaves that point cannot see the next lantern. The owner saw this on 2026-11-29. Commits A and B changed the placement and the slots. [TODO: owner to confirm before submission whether commits A to C fix this on the owner's camera.]

## Accomplishments

The game runs on a public URL. On 2026-11-25 the Home-to-end-card route ran against the public URL in simulated input, with Reduced motion and muted audio, and recorded no page errors, console errors or HTTP responses of 400 or more (journal, garden-level 12.6). That check ran before the hall-level, bloom-garden and art-and-theme work.

The bug log has five real bugs. Each has its seed or reproduction and a regression test.

The art is the owner's: 41 image files, made with Higgsfield (Seedream 5.5) between 2026-11-29 and 2026-12-02 and listed one by one in `docs/licenses.md`.

The suite has 213 test files with 2,322 tests, and 33 end-to-end tests (journal, 2026-12-02).

## What we learned

Writing the rules down before the code saved rework. The 13 ambiguities that Kiro found in the steering would otherwise have become bugs in code.

Property tests find the edge cases that examples miss, especially at floating-point edges: grid cell boundaries, the extreme points of a placed disc, and the ease function near 1. The failing seed is the useful output, because it reproduces the case every time.

A fixture that always has a good answer hides the failure. Our reach tests always had four usable slots, so they never showed the one-hand bug.

A camera check found what no test could: the real frame rate, and what one hand can reach.

## What's next

After the contest, the stretch list in `.kiro/steering/product.md`, one item at a time. It has a second challenge in Whisper Hall, a second layout for journey B, a low-resolution reveal mask, a torso-lean path choice, jitter-driven target sizing, and pose inference in a Web Worker if measurement shows it is needed.
