# Garden of Echoes

![The Garden of Echoes home screen: a moonlit forest, the title, the Start and Try without camera buttons, and a still of the Lantern Glade](docs/home.png)

Garden of Echoes is a calm, haunting browser game that you play with your hands and head in front of a webcam, or with a mouse. It first measures how far you can reach comfortably, and it places every lantern, spirit and echo inside that range. The garden starts dead and grey, and colour returns as you play. Play it at https://stavroska.github.io/marrow-garden-of-echoes/.

It is an entry for Kiroween 2026, Costume Contest category. The write-up is in [docs/writeup.md](docs/writeup.md).

## How to play

With a camera, press Start, allow the camera, and choose one hand or both. Move each hand where it is comfortable while the game calibrates. Then reach for the lanterns and hold a hand over one until it lights. Video stays on your device.

Without a camera, press Start and choose "Try without camera". Your mouse or touch pointer becomes the wisp, and the game labels this mode "Simulated input".

Keyboard: Tab moves between controls, Enter or Space activates the focused control, and Escape opens Pause after Home. Home and Pause have a Full screen button. In full screen the first Escape leaves full screen, and the next one opens Pause. In Whisper Hall, Enter or Space holds the simulated pointer on the focused target.

The journey has four stages: Lantern Glade, Whisper Glade (with a choice of two paths), Whisper Hall (an echo memory challenge), and Bloom, where you draw plants in the air and save the garden in your browser.

## Run it locally

Use Node 24, as pinned in `.nvmrc` and in the deploy workflow. `package.json` accepts Node `^22.22.2`, `^24.15.0` or `>=26.0.0`.

```sh
npm install
npx playwright install chromium   # once, only for the end-to-end tests
npm run dev                       # the game at http://localhost:5173
```

Checks:

```sh
npm run typecheck
npm run lint
npm test
npm run test:e2e                  # starts the app and runs the browser tests in Chromium
npm run simulate                  # the headless session simulator
npm run build                     # builds the app into apps/garden-of-echoes/dist
```

The target browsers are desktop Chrome and Edge on Windows, with a webcam. On a phone the page opens and the mode without a camera starts, but the layout is not adapted and it has not been tested on a real device.

## Project layout

- `packages/marrow`: the input engine. Pose input, filtering, the comfort map, placement, dwell selection, the tracking lifecycle, the simulator, and the shared setup screens. It has no game content.
- `packages/world-view`: the 2.5D view on PixiJS. Projection, head parallax, travel between scenes, and the scene manager.
- `apps/garden-of-echoes`: the game. The session state machine, the four stages, the journeys between them, the art, the audio and the saved garden.
- `.kiro`: the Kiro specs in `specs/` (requirements, design and tasks for six features) and the steering files in `steering/`.
- `docs`: the write-up, the Kiro journal, the bug log, the architecture notes and the licence list.
- `tests`: checks that span packages, and the Playwright browser tests in `tests/e2e`.

## How it was built

Kiro IDE built the input engine (marrow-input), the world view (world-view) and the first thirteen tasks of garden-level, from 2026-11-15 to 2026-11-29, with spec-driven development and the steering files. When the Kiroween credits ran out on 2026-11-29, Claude Code (Opus 5.5 and Sonnet 5.5) wrote the rest: the art-and-theme, hall-level and bloom-garden specs, their code, and the final fixes. It followed the same rules: a spec before the code, one commit per sub-task, and the checks passing before each commit. Its journal entries name the tool, and its commits carry a `Co-Authored-By: Claude` trailer. All the code was written after the first commit on 2026-11-15; third-party components are listed in docs/licenses.md.

Read more in [docs/writeup.md](docs/writeup.md), the running build log in [docs/kiro-journal.md](docs/kiro-journal.md), the specs in [.kiro/specs](.kiro/specs), and the steering in [.kiro/steering](.kiro/steering).

## Privacy

The camera stays on your device. Pose tracking runs in your browser with a model and WebAssembly files that this site serves itself, not a third-party host. Video frames are never stored or sent anywhere. The game saves only your settings and your garden, in the browser's local storage.

This game is not a medical or therapy tool.

## Licence

The code is under the MIT licence. See [LICENSE](LICENSE).

Third-party components keep their own licences:

- Atkinson Hyperlegible and Cormorant Garamond fonts: SIL Open Font License 1.1 (`apps/garden-of-echoes/public/fonts`).
- MediaPipe Tasks Vision and the Pose Landmarker model: Apache License 2.0 (`apps/garden-of-echoes/public/mediapipe`).
- The art files in `apps/garden-of-echoes/public/art` were made by the owner with Higgsfield (Seedream 5.5) for this project. Higgsfield's terms of use, checked on 2026-12-01, do not restrict commercial use of the outputs. The files and the conditions are listed in docs/licenses.md.

Each dependency and file is listed in [docs/licenses.md](docs/licenses.md).
