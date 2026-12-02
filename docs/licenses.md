# Licenses

Every dependency added to this repository, with its exact version and licence. Licences were read from each installed package's `package.json`.

## Direct dependencies

| Package | Version | Licence | Where | Purpose |
|---|---|---|---|---|
| react | 19.3.1 | MIT | app (`dependencies`) | UI |
| react-dom | 19.3.1 | MIT | app (`dependencies`) | UI |
| @types/react | 19.3.0 | MIT | root (`devDependencies`) | Types |
| @types/react-dom | 19.3.0 | MIT | root (`devDependencies`) | Types |
| @types/node | 24.19.2 | MIT | root (`devDependencies`) | Types for config files and tests |
| typescript | 6.0.3 | Apache-2.0 | root (`devDependencies`) | Language, type checking |
| vite | 8.3.8 | MIT | root (`devDependencies`) | Dev server and build |
| @vitejs/plugin-react | 6.3.0 | MIT | root (`devDependencies`) | React support in Vite |
| vitest | 5.1.0 | MIT | root (`devDependencies`) | Unit tests |
| fast-check | 4.10.2 | MIT | root (`devDependencies`) | Property-based tests |
| @playwright/test | 1.65.1 | Apache-2.0 | root (`devDependencies`) | End-to-end tests |
| eslint | 10.15.0 | MIT | root (`devDependencies`) | Linting |
| typescript-eslint | 8.72.2 | MIT | root (`devDependencies`) | TypeScript support for ESLint |
| @mediapipe/tasks-vision | 1.2.3 | Apache-2.0 | `packages/marrow` (`dependencies`) | Pose Landmarker (lite) for camera input; imported only in `src/input` |
| @testing-library/react | 16.3.3 | MIT | root (`devDependencies`) | Component tests for the React setup UI |
| @testing-library/dom | 10.4.2 | MIT | root (`devDependencies`) | Required peer of the Testing Library packages |
| @testing-library/user-event | 14.6.12 | MIT | root (`devDependencies`) | User-interaction simulation in component tests |
| @testing-library/jest-dom | 7.0.1 | MIT | root (`devDependencies`) | DOM matchers for Vitest |
| jsdom | 31.0.1 | MIT | root (`devDependencies`) | DOM environment for component tests |
| pixi.js | 8.22.0 | MIT | `packages/world-view` (`dependencies`) | Renderer for the world-view Scene Manager; imported only in `packages/world-view/src/pixi` |

All versions are pinned exactly in `package.json`, and `package-lock.json` is committed. The six packages added on 2026-11-16 (`@mediapipe/tasks-vision` plus the component-test stack) were approved in chat and installed with exact pins for the marrow-input spec.

## Browser binary (development only)

| Item | Licence | Notes |
|---|---|---|
| Chromium (with its headless shell and ffmpeg), downloaded by `npx playwright install chromium` | Chromium project licences (mostly BSD-3-Clause, plus third-party component licences, see https://www.chromium.org/chromium-os/licensing/) | Used only to run `npm run test:e2e`. Not shipped with the app. Playwright's other browsers are not installed. |

## Transitive dependencies

Scan of the installed `node_modules` tree (three levels deep) on 2026-11-15, counting packages by licence: MIT 103, Apache-2.0 17, ISC 6, BSD-2-Clause 6, BSD-3-Clause 2, BlueOak-1.0.0 2, MPL-2.0 2.

Rescan on 2026-11-16, after the six additions, counting every `node_modules` package manifest that has a name and version (whole tree, so not directly comparable with the three-level scan above): MIT 149, Apache-2.0 21, BSD-2-Clause 8, ISC 7, BlueOak-1.0.0 4, BSD-3-Clause 3, MPL-2.0 2 (194 manifests). Every licence is permissive and no new licence family appeared: `@mediapipe/tasks-vision` is Apache-2.0, and the component-test stack with its transitive dependencies is MIT, BSD, ISC and Apache-2.0.

The two MPL-2.0 packages are `lightningcss` and its Windows binary `lightningcss-win32-x64-msvc` (1.33.0), pulled in by Vite as a build tool. They are not modified and their code is not part of the app bundles.

`npm audit` reports 7 moderate findings, unchanged by the 2026-11-16 additions, all from `minimatch` inside `@typescript-eslint/typescript-estree`, a development-only linting dependency. The suggested fix is a downgrade of typescript-eslint, which is outside the approved versions, so it is not applied.

On 2026-11-20, `pixi.js` 8.22.0 (MIT) was added to `packages/world-view` with `npm install pixi.js@8.22.0 --save-exact -w world-view`, as Requirement 16.1 approves. The lockfile gained 12 entries: `pixi.js` and 11 transitive packages, which are listed below. Their licences were read from each installed `package.json` under `node_modules`, not from the registry metadata. The install also rewrote the root lockfile entry's `engines` field to match the root `package.json` (`^22.22.2 || ^24.15.0 || >=26.0.0`); no other existing entry changed. The install output printed `found 0 vulnerabilities`, which differs from the 7 moderate findings in the note above; that difference is not investigated here.

| Package | Version | Licence | Source URL (tarball in the lockfile) |
|---|---|---|---|
| `@pixi/colord` | 2.9.6 | MIT | https://registry.npmjs.org/@pixi/colord/-/colord-2.9.6.tgz |
| `@types/earcut` | 3.0.0 | MIT | https://registry.npmjs.org/@types/earcut/-/earcut-3.0.0.tgz |
| `@webgpu/types` | 0.1.74 | BSD-3-Clause | https://registry.npmjs.org/@webgpu/types/-/types-0.1.74.tgz |
| `@xmldom/xmldom` | 0.8.15 | MIT | https://registry.npmjs.org/@xmldom/xmldom/-/xmldom-0.8.15.tgz |
| `earcut` | 3.2.4 | ISC | https://registry.npmjs.org/earcut/-/earcut-3.2.4.tgz |
| `eventemitter3` | 5.0.4 | MIT | https://registry.npmjs.org/eventemitter3/-/eventemitter3-5.0.4.tgz |
| `gifuct-js` | 2.1.2 | MIT | https://registry.npmjs.org/gifuct-js/-/gifuct-js-2.1.2.tgz |
| `ismobilejs` | 1.1.1 | MIT | https://registry.npmjs.org/ismobilejs/-/ismobilejs-1.1.1.tgz |
| `js-binary-schema-parser` | 2.0.3 | MIT | https://registry.npmjs.org/js-binary-schema-parser/-/js-binary-schema-parser-2.0.3.tgz |
| `parse-svg-path` | 0.2.0 | MIT | https://registry.npmjs.org/parse-svg-path/-/parse-svg-path-0.2.0.tgz |
| `tiny-lru` | 11.4.7 | BSD-3-Clause | https://registry.npmjs.org/tiny-lru/-/tiny-lru-11.4.7.tgz |

All eleven licences are permissive (MIT, BSD-3-Clause, ISC). `js-binary-schema-parser` is a dependency of `gifuct-js`, so it is not among the ten direct dependencies of `pixi.js` that design section 10 lists.

## Vendored runtime assets

Four files are copied into `apps/garden-of-echoes/public/mediapipe/` and served from `BASE_PATH`, never from a third-party host (requirements 4.4, 4.5, 28.11). The test `vendored_assets_match_licenses` (`tests/vendored-assets.test.ts`) recomputes the SHA-256 of every file below and fails if a file is missing from this table, listed here but absent, or has another hash. Hashes are lowercase hexadecimal.

| File | Source URL | Downloaded | Licence | SHA-256 |
|---|---|---|---|---|
| `apps/garden-of-echoes/public/mediapipe/wasm/vision_wasm_internal.js` | https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.2.3.tgz | 2026-11-18 | Apache-2.0 | 2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309 |
| `apps/garden-of-echoes/public/mediapipe/wasm/vision_wasm_internal.wasm` | https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.2.3.tgz | 2026-11-18 | Apache-2.0 | 225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf |
| `apps/garden-of-echoes/public/mediapipe/models/pose_landmarker_lite.task` | https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task | 2026-11-18 | Apache-2.0 | 59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a |
| `apps/garden-of-echoes/public/mediapipe/LICENSE` | https://www.apache.org/licenses/LICENSE-2.0.txt | 2026-11-18 | Apache-2.0 | cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30 |

Notes:

- The two files from the npm package were copied on 2026-11-18 from `node_modules/@mediapipe/tasks-vision/wasm/` (package 1.2.3, installed on 2026-11-16 from the tarball above, whose integrity hash is in `package-lock.json`). Their licence is the `license` field of the package's `package.json`: `Apache-2.0`. The package ships no separate licence file.
- `FilesetResolver.forVisionTasks(basePath)` builds exactly two URLs, `<basePath>/vision_wasm_internal.js` and `<basePath>/vision_wasm_internal.wasm`. The `vision_wasm_module_internal` pair in the package is used only when a second argument `true` is passed, which the camera source does not do, so those two files are not vendored. Chromium 159, Chrome 158 and Edge 157 requested only the two vendored files (task 15.3 in the journal).
- The model was downloaded on 2026-11-18 from the versioned path `float16/1/`. The `latest` path reported the same size (5,777,746 bytes) and the same MD5 (`04a75ddf7c811ac7a1a4523266dd7d88`) in the server's headers at that date. Its licence is read from Google's official model card for the Pose Landmarker models, "Model Card BlazePose GHUM 3D" (https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf), the card the Pose Landmarker documentation links for the lite model. The card states "LICENSED UNDER Apache License, Version 2.0".
- `LICENSE` is the full, unmodified Apache License 2.0 text from the URL in its row, added on 2026-11-18 because section 4(a) requires a copy of the licence with every redistribution of the two WASM files and the model. `vite build` copies it to `dist/mediapipe/LICENSE`. The npm package 1.2.3 has no NOTICE file (its file list is the bundles, `package.json`, `README.md`, `vision.d.ts` and the four WASM files; the README only mentions a "Privacy Notice"), and the model card names none, so no NOTICE file is vendored.

## Fonts

The two families of `art-and-motion.md` ("Type") are self-hosted in `apps/garden-of-echoes/public/fonts/` and served from `BASE_PATH`, never from a font host (art-and-theme Req 5.1). The woff2 files are the Latin subsets that the Google Fonts css2 API served on 2026-12-02 for `family=Cormorant+Garamond:wght@600&family=Atkinson+Hyperlegible:wght@400;700` (the `latin` unicode-range). Each family's licence was confirmed in its folder of https://github.com/google/fonts (`ofl/cormorantgaramond`, `ofl/atkinsonhyperlegible`): `METADATA.pb` says `license: "OFL"`, and `OFL.txt` is the SIL Open Font License 1.1, which allows the fonts to be bundled and redistributed with software if the licence and copyright notice go with them, so each family's `OFL.txt` is copied beside its files. The test `tests/font-files.test.ts` recomputes each hash and fails on a missing, extra or changed file.

| File | Source URL | Downloaded | Licence | SHA-256 |
|---|---|---|---|---|
| `apps/garden-of-echoes/public/fonts/cormorant-garamond-600-latin.woff2` | https://fonts.gstatic.com/s/cormorantgaramond/v21/co3umX5slCNuHLi8bLeY9MK7whWMhyjypVO7abI26QOD_iE9KnTOig.woff2 | 2026-12-02 | OFL-1.1 (Copyright 2015 the Cormorant Project Authors) | ae062b6d5ae308e7edf61b28b07b9984bbb6e961b1f34d9b2c2f4389c33f21ea |
| `apps/garden-of-echoes/public/fonts/cormorant-garamond-OFL.txt` | https://raw.githubusercontent.com/google/fonts/main/ofl/cormorantgaramond/OFL.txt | 2026-12-02 | OFL-1.1 (the licence text) | 60700d351cac4650c51f3f9db318d2a420f8b45052dba2715eb5fec41f0f6956 |
| `apps/garden-of-echoes/public/fonts/atkinson-hyperlegible-400-latin.woff2` | https://fonts.gstatic.com/s/atkinsonhyperlegible/v12/9Bt23C1KxNDXMspQ1lPyU89-1h6ONRlW45G04pIo.woff2 | 2026-12-02 | OFL-1.1 (Copyright 2020 Braille Institute of America, Inc.) | d64ba838ef5472bba248620ec4fd8b5aa7cf0db2908e0bb230600caf279ba7bc |
| `apps/garden-of-echoes/public/fonts/atkinson-hyperlegible-700-latin.woff2` | https://fonts.gstatic.com/s/atkinsonhyperlegible/v12/9Bt73C1KxNDXMspQ1lPyU89-1h6ONRlW45G8Wbc9dCWP.woff2 | 2026-12-02 | OFL-1.1 (Copyright 2020 Braille Institute of America, Inc.) | 140e2bd25a7315c8a062508391426b0d8c3297400c947b8d847be28f73a199f0 |
| `apps/garden-of-echoes/public/fonts/atkinson-hyperlegible-OFL.txt` | https://raw.githubusercontent.com/google/fonts/main/ofl/atkinsonhyperlegible/OFL.txt | 2026-12-02 | OFL-1.1 (the licence text) | f32d22b3908fcad2c86a74000614ec22e6a7f66ea7e867e616026a27aebdc143 |

## Art

The owner made every image below for this project with Higgsfield (Basic plan, paid), model Seedream 5.5, between 2026-11-29 and 2026-12-01, from the prompts in `docs/art-prompts.md` (the file number names the prompt; "reworked" means the owner changed the prompt in review). The generations ran on the owner's account, some of them through the Higgsfield MCP from Claude Code, and the owner approved each image. Rows marked "local ffmpeg variant" are not new generations: they are mirrored or recoloured copies of the generated file named in the Job column, made locally at the owner's request.

Licence: Higgsfield's Terms of Use (last updated 2026-10-23, Section 4.4) say Higgsfield claims no ownership of a user's inputs or outputs and does not restrict commercial use of outputs; the right does not depend on the plan, and the Basic plan's downloads carry no visible watermark. Checked on 2026-12-01 against https://higgsfield.ai/terms-of-use-agreement and the help-center page "Who owns my generations and can I use them commercially". Conditions that still apply: the outputs may not be used to train or improve AI models (Sections 5.1 and 5.2), Higgsfield keeps a non-exclusive licence to the outputs (Section 4.4), outputs are not guaranteed unique, and an output must be removed if Higgsfield gives notice that it infringes (Section 6.6). No attribution to Higgsfield is required.

Each image was upscaled or cropped locally with ffmpeg and converted to WebP (quality 85, alpha kept) by `scripts/art-to-webp.mjs`. The PNG masters and the generation log stay outside the repository (`art/incoming/`, gitignored). The owner's reference mockups are not shipped and get no line. The test `tests/art-files.test.ts` checks that every file in `apps/garden-of-echoes/public/art` has a row here.

| File | Date | Tool and model | Job | Prompt | Generated | Delivered | Maker |
|---|---|---|---|---|---|---|---|
| `apps/garden-of-echoes/public/art/forest-sky.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | 7a4d0c90-a304-435d-81b6-49efd14219e6 | file 7 (night sky with moon) | 3120x1328 | 3840x1440 (centre crop) | the owner, for this project |
| `apps/garden-of-echoes/public/art/forest-hills.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | ce003106-0db4-4fa2-a6c4-1b26dadb7b19 | file 8 (hazy rolling hills) | 3120x1328 | 3840x871 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/forest-fartrees-a.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | 8e1c971b-9f91-4293-84b5-7a933efa5e17 | file 9 (distant forest band) | 3120x1328 | 3840x1152 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/fog-1.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | 3d5d143b-ed67-444d-a7ba-5728bceabfc4 | file 10 (fog patch) | 1552x656 | 1600x541 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/foliage-1.webp` | 2026-12-02 | Higgsfield, Seedream 5.5 | 175dae4d-c719-4bff-8410-246d643cc401 | file 12 (hanging branches, translucent glass leaves) | 1248x832 | 1200x448 (inner edge faded, trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/grass-1.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | a79744a7-9fd2-47b3-a8f6-efcbaffe07cc | file 15 (foreground grass clump) | 1552x656 | 800x329 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/glade1-ground.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | 79126a24-d3b2-491b-a933-00aa44b3dc5c | file 17 (glade ground with stone path) | 3120x1328 | 3840x1002 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/glade1-trunk-left.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | 5488a997-dee0-4950-9ab2-daa0211b1242 | file 18 (trunk at the left edge) | 1536x2720 | 808x2160 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/glade1-trunk-right.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | 2576151b-0530-42e8-8b44-152742756196 | file 19 (trunk at the right edge) | 1536x2720 | 989x2160 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/lantern-unlit.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | bf355919-2ccc-448a-a497-199f81fc491a | file 1 (unlit lantern on a post) | 1024x1024 | 512x512 (downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/lantern-lit.webp` | 2026-11-29 | Higgsfield, Seedream 5.5 | e2ac9e9b-6651-439f-a7c8-f744741bddeb | file 2 (edit of the unlit lantern, panes lit) | 1024x1024 | 512x512 (downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/glade2-ground.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 0b2b964c-50c2-425c-9c77-9b55f7be69a7 | file 20, reworked with the owner (soil path in a dot net, dotted mounds) | 3120x1328 | 3840x965 (trimmed, mirrored) | the owner, for this project |
| `apps/garden-of-echoes/public/art/forest-fartrees-b.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 31ac3335-0fe5-4adc-ac03-c65313969169 | file 21 (second distant forest band, mossy arch) | 3120x1328 | 3840x1233 (trimmed) | the owner, for this project |
| `apps/garden-of-echoes/public/art/glade2-trunk-left.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | ea9b2e05-6be3-4232-8bd2-8add68fd7bd6 | file 22, in the owner's spiral-band style | 1536x2720 | 739x2160 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/glade2-trunk-right.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | c0f118a8-7cf4-40b2-ab97-fc7847f3b4f9 | file 23, in the owner's spiral-band style | 1536x2720 | 1066x2160 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/fog-2.webp` | 2026-12-01 | local ffmpeg variant (no generation) | from 3d5d143b-ed67-444d-a7ba-5728bceabfc4 (fog-1) | mirror of fog-1, scaled lower, hue -35 | n/a | 1600x440 | the owner, for this project |
| `apps/garden-of-echoes/public/art/foliage-2.webp` | 2026-12-02 | local ffmpeg variant (no generation) | from 175dae4d-c719-4bff-8410-246d643cc401 (foliage-1) | mirror of foliage-1, hue +22 | n/a | 1200x448 | the owner, for this project |
| `apps/garden-of-echoes/public/art/foliage-3.webp` | 2026-12-02 | local ffmpeg variant (no generation) | from 175dae4d-c719-4bff-8410-246d643cc401 (foliage-1) | centre crop of foliage-1 scaled up, hue +35 | n/a | 1200x640 | the owner, for this project |
| `apps/garden-of-echoes/public/art/grass-2.webp` | 2026-12-01 | local ffmpeg variant (no generation) | from a79744a7-9fd2-47b3-a8f6-efcbaffe07cc (grass-1) | mirror of grass-1, scaled lower, bells shifted to pink | n/a | 800x280 | the owner, for this project |
| `apps/garden-of-echoes/public/art/spirit-blue.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | af24c36e-100a-458d-9808-df7eed52544a | file 3 (blue spirit with a water-drop) | 1024x1024 | 512x512 (downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/spirit-gold.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 71e9260d-6962-4f0a-b598-8863d0b6ff3e | file 4 (edit of the blue spirit, gold with a leaf) | 1024x1024 | 512x512 (downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/echo-orb.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | c4c49ba9-f2ba-4a02-a2bb-1813b60d1782 | file 5 (empty glass orb; glass alpha rebuilt locally) | 1024x1024 | 512x512 (downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/echo-swirl.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 0e2cd3d4-d5f4-49c2-a9ca-811acca1e886 | file 6 (violet mist swirl) | 1024x1024 | 512x512 (scaled to 410 and centred) | the owner, for this project |
| `apps/garden-of-echoes/public/art/stones-1.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 77a7ae70-13e0-493f-88a2-f7365151b7a1 | file 24 (dotted stones, owner's recolour) | 1248x832 | 600x357 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/stones-2.webp` | 2026-12-01 | local ffmpeg variant (no generation) | from 77a7ae70-13e0-493f-88a2-f7365151b7a1 (stones-1) | mirror of stones-1, violet and blue stones recoloured | n/a | 600x357 | the owner, for this project |
| `apps/garden-of-echoes/public/art/mushrooms-1.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | d6f51afc-49ad-4123-bdc1-61aaaf8702c1 | file 26 (four dotted mushrooms) | 1248x832 | 553x400 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/mushrooms-2.webp` | 2026-12-01 | local ffmpeg variant (no generation) | from d6f51afc-49ad-4123-bdc1-61aaaf8702c1 (mushrooms-1) | mirror of mushrooms-1, caps recoloured | n/a | 553x400 | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-exterior.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 7a38e4f6-f0ad-4dc8-b4d0-a58c99f132a5 | file 28, reworked with the owner (stone hall among trees) | 2496x1664 | 1600x937 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-door-frame.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | e74ed93a-04ad-497d-95d7-cf1ba45eb842 | file 29, reworked with the owner (arched door frame) | 1664x2496 | 907x1400 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-door-leaf.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 2d66641d-8f6f-42ae-8535-ec7d20d5c3b8 | file 30 (edit of the door frame; leaf cut out locally) | 1664x2496 | 907x1400 (same box as the frame) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-wall.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 25f43708-1dcc-4907-a80e-2a5d9d208c7b | file 31, reworked with the owner (back wall with windows) | 3120x1328 | 3840x1440 (upscaled, centre crop) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-columns.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | a8c4d256-7b8c-4ae5-b22a-aa1b59210d83 | file 32 (stone column) | 768x1360 | 416x1800 (trimmed, upscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-furniture.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 74fa9644-8146-46d4-996d-df28c4ae95e8 | file 33 (chair, table and chest) | 1168x880 | 1200x690 (trimmed, upscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-arch.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 45f04ed9-7423-4d01-8199-f88b5875015c (corners from ba5eaf3d-9908-43ab-81b6-093e9fc7e267) | file 34, reworked with the owner (foreground stone arch) | 3120x1328 | 3840x1440 (upscaled, centre crop) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-drape-left.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 43bc815b-d5f8-4a95-8b0d-a94b8dae26a3 | file 35 (wine drape at the left edge) | 1536x2720 | 573x2160 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-backdoor-frame.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 089efbcd-ab44-4546-9d17-fd6c6e21b47e | file 37, reworked with the owner (carved back door frame) | 1664x2496 | 920x1400 (trimmed, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/hall-backdoor-leaf.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | d302793c-45c8-40d5-891e-3010814103df | file 38 (edit of the back door frame; leaf cut out locally) | 1664x2496 | 920x1400 (same box as the frame) | the owner, for this project |
| `apps/garden-of-echoes/public/art/candle-unlit.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 65859417-23c5-4f6b-ae3a-499c84a4dd11 | file 39 (unlit candle in a holder) | 768x1360 | 256x512 (cropped, downscaled) | the owner, for this project |
| `apps/garden-of-echoes/public/art/candle-lit.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 1629bf56-36d7-417d-a0cf-7546235399f6 | file 40 (edit of the unlit candle, flame lit) | 768x1360 | 256x512 (same crop as unlit) | the owner, for this project |
| `apps/garden-of-echoes/public/art/bloom-backdrop.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 222dd126-7bec-4f36-b029-6d2c7a3ea4a0 | file 41, reworked (garden behind the hall at night) | 3120x1328 | 3840x1440 (upscaled, centre crop) | the owner, for this project |
| `apps/garden-of-echoes/public/art/bloom-ground.webp` | 2026-12-01 | Higgsfield, Seedream 5.5 | 743917af-2977-48d7-b0af-520ce2b3c67a | file 42, reworked (open garden ground; one mound recoloured locally) | 3120x1328 | 3840x903 (trimmed, upscaled) | the owner, for this project |

Reused in code, with no file of its own: `hall-drape-right` is `hall-drape-left` mirrored. Each grey version is derived at load time and never saved (`scene/greyRamp.ts`).
