# Implementation plan: art-and-theme

> Written with Claude Code (Opus 5.5), not Kiro (see `requirements.md`).

Rules: one commit per sub-task, with a journal entry naming the tool, and push after each one. `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:e2e` run one after another before each commit. Throwaway files go in `.scratch/`.

- [x] 1. The art in the game (Lantern Glade)
  - [x] 1.1 (4b588c5) Image port in `world-view/pixi`: types, `images.ts` layout, ports, Pixi adapter, fakes, Scene Manager layers and targets. Tests: layout per fit and anchor; a layer with images creates sprites with the right bounds, flip and group; accent images take `accentAlpha`; a target with an image has its sprite pinned and scaled with depth; layers with shapes only draw as before. _Requirements: 1.1–1.7_
  - [x] 1.2 (39e3c71) `scripts/art-to-webp.mjs`, the 11 WebP files, licence lines, and the allowlist in `tests/no-image-files.test.ts`. Test: every file in `public/art` is an art file name and has a licence line. _Requirements: 2.1–2.4_
  - [x] 1.3 (8e2a0ed) Registry, grey ramp, art store, `spriteSlot` image, loading from `main.tsx`, the wait in `GardenStage`. Tests: grey property test; the registry falls back to the placeholder for a missing file; no grey for a target; reuse flips. _Requirements: 3.1–3.4_
  - [x] 1.4 Lantern Glade bands, the reveal, the lantern images and glow, the e2e changes. Tests: reveal monotonic; no foreground band crosses the middle band; the e2e suite stays green. Then a visual check by the owner (V1–V6 in `kiro-playbook.md`, section 7). _Requirements: 4.1–4.6_
- [ ] 2. The themed interface (fonts, panels, wisp, flame ring, Home). _Requirement 5_
  - [x] 2.1 Fonts in `public/fonts` with their OFL text and licence rows, `@font-face` in `ui/fonts.css`, the missing tokens in `theme.ts`, every `--marrow-*` value from the steering tokens, and the page background. Tests: every font file has a licence row with its hash; `themeCss` against the new token map; the new contrast pairs. _Requirements: 5.1, 5.2_
  - [x] 2.2 Candle-lit panels and buttons on every screen, the focus ring, the night band under the instruction line and the level title, and the dim on Pause and the hold. Tests: no hex in a component; the focus ring rule for every button class; the panel rule. _Requirements: 5.3, 5.4, 5.5_
  - [x] 2.3 The wisp and the flame ring (`ui/wisp.ts`, `ui/flameRing.ts`), used by the camera layer and the simulated stage. Tests: one ring look for both inputs; no trail in Reduced; the ring tests keep their meaning. _Requirements: 5.6, 5.7_
  - [ ] 2.4 The themed Home: backdrop, particle canvas, title, panel and the entry. Tests: the Home tests as they are; Reduced has no zoom and no entry motion; Playwright at 360 and 1280 px, and no request to a font host. _Requirement 5.8_
- [ ] 3. Ambient motion and particles. _Requirement 6_
- [x] 4. The remaining forest and journey files, as they arrive (registry only). All 41 delivered files are registered; `hall-drape-right` is `hall-drape-left` mirrored. The scene bands of the forest, Whisper Glade, the hall and Bloom draw them. The targets and the hall decoration draw them too (`scene/targetArt.ts`, `ui/hallDecor.ts`): the spirits, the path options as lanterns, the echo orbs with the turning swirl, the candles and both doors; the journey props (stones, mushrooms) stand on the glade grounds and the hall exterior among the Whisper Glade's far trees. The replay and door targets stay discs.
