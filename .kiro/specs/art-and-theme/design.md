# Design: art-and-theme

> Written with Claude Code (Opus 5.5), not Kiro (see `requirements.md`).

## 1. The image port (Req 1)

### 1.1 Types (`world-view/pixi/types.ts`)

```ts
interface ImageSpec {
  readonly source: unknown;           // an HTMLImageElement or HTMLCanvasElement; world-view never reads it
  readonly width: number;             // pixel size of the source
  readonly height: number;
  readonly bounds: Rect;              // unit coordinates, as ShapeSpec
  readonly fit?: 'stretch' | 'width' | 'height' | 'cover';  // default 'stretch'
  readonly anchor?: Vec2;             // the point of the bounds (0..1 each) the image is pinned to; default centre
  readonly flipX?: boolean;
  readonly accent?: boolean;          // alpha = FrameData.accentAlpha
}
SceneLayerSpec.images?: readonly ImageSpec[]    // optional, so every existing layer spec stays valid

interface TargetImage { source; width; height; size: number /* side of the longer edge, in hit radii */; pin: Vec2 /* image point at the target centre */ }
interface TargetGlow { readonly radius: number /* in hit radii */; readonly rings: number; readonly alpha: number }
SceneTarget.image?: TargetImage; SceneTarget.glow?: TargetGlow
```

### 1.2 Layout (`pixi/images.ts`, pure)

`imageRect(spec, aspect)` returns the drawn rectangle in layer units. The bounds become a box in screen units (x times the aspect). The fit sets the size: `stretch` is the box, `width` keeps the box width and the image's ratio, `height` keeps the box height, and `cover` takes the larger of the two. The anchor pins the same relative point of the image and of the box. Unit tests cover each fit and anchor.

### 1.3 Ports

- `SpriteLike { x; y; width; height; alpha; visible; flipX }`, from `PixiPorts.createSprite(source)`. A flip is a negative x scale with the x moved by the width, and it is done inside the adapter.
- `ContainerLike.addChild` takes a `SpriteLike` too.
- `GraphicsLike.fill(colour, alpha?)` gets an optional alpha, used by the glow.
- `pixiPorts.ts` keeps one `Texture` per source in a `WeakMap`, so a scene rebuild (the backdrop switch) does not upload the art again. A sprite is destroyed without its texture.
- `fakes.ts` adds `FakeSprite` and records the created sprites.

### 1.4 The Scene Manager

Each layer root gets this order: the base Graphics, a base image container, the accent Graphics, an accent image container. `redraw` lays out the images again (it removes the children and creates sprites). The accent container takes `accentAlpha` with the accent Graphics.

A target container holds its Graphics first (the disc, or the glow), then its sprite, if it has one. With an image, the disc is not drawn. With a glow, `rings` circles at radii from `radius` down to `radius / rings` are filled in the colour at `alpha` each, so the overlap makes a soft centre. `setDepthScale` scales the Graphics and the sprite together.

## 2. The files (Req 2)

`scripts/art-to-webp.mjs` runs `ffmpeg -i <png> -c:v libwebp -quality 85 -pix_fmt yuva420p` (yuv420p for an opaque file) for each name given, or for each PNG in `art/incoming` whose name is an art file name. It runs on the owner's machine only. The 11 Lantern Glade files go from about 26 MB to about 2 MB.

## 3. The registry and the grey version (Req 3)

- `scene/artRegistry.ts` (pure): `ART` maps each art file name to `{ file, size }`, `{ reuse, flipX }` or nothing, plus `grey: boolean`. Reuse today: `fog-2` = `fog-1` flipped, `grass-2` = `grass-1` flipped, `foliage-2` = `foliage-1` flipped, `glade2-trunk-left` = `glade1-trunk-right` flipped, `glade2-trunk-right` = `glade1-trunk-left` flipped.
- `scene/greyRamp.ts` (pure): `greyPixels(rgba, ramp, wash, amount)` rewrites the RGB of each pixel in place. Luminance is `0.2126 R + 0.7152 G + 0.0722 B` on the sRGB values. It is placed at `L / 255 * 7` on the eight ramp steps and interpolated linearly, then mixed towards `night2` by `amount`. Property test (fast-check): alpha is unchanged; before the wash, the colour lies on the segment between two adjacent steps; a lighter input never gives a darker output.
- `scene/artStore.ts` (browser): `startArtLoading(baseUrl)` loads each file with `new Image()` and `decode()`, and derives the grey version on a canvas with `getImageData` and `putImageData`. `artOf(name)` returns `{ colour, grey?, width, height, flipX }` or `undefined`. `artReady()` resolves when every file has loaded or failed. A failure logs one warning.
- `spriteSlot(name)` adds `image` when `artOf(name)` has one, and keeps the placeholder `drawable`.
- `main.tsx` calls `startArtLoading` before the first render. `GardenStage` waits for `artReady()` or `ART_WAIT_MS` (tune, 4000 ms in `session/tuning.ts`), whichever comes first, before it builds a scene.
- The wash amount `greyWash` is 0.15, in `session/tuning.ts` (tune). The wash colour `night2` (`#142257`) is the constant `GREY_WASH_HEX` in `scene/artStore.ts`, checked against the steering line by a test. It is not a token in `ui/theme.ts`, because a `night2` token would turn on the `night2` fill of the forest's layer-1 and hide the sky (owner's decision, 2026-11-29).

## 4. The Lantern Glade (Req 4)

### 4.1 Bands (screen units, the play area is 16:9)

| Layer | File | Bounds and fit |
|---|---|---|
| layer-0 sky | forest-sky | cover of x -0.05..1.05, y -0.05..1.05, anchored bottom centre |
| layer-1 hills | forest-hills | width over x -0.15..1.15, bottom at y 0.78 |
| layer-2 far trees | forest-fartrees-a | width over x -0.1..1.1, bottom at y 0.86 |
| layer-2 far trees | fog-1, fog-2 | width over x -0.1..0.55 and 0.45..1.1, bottom at y 0.86 |
| layer-3 interaction | glade1-ground | width over x -0.1..1.1, bottom at y 1.02 |
| layer-4 foreground | trunks | height over y -0.03..1.03, the left one anchored at x -0.12, the right one at x 1.12 |
| layer-4 foreground | foliage-1, foliage-2 | width over x -0.1..0.3 and 0.7..1.1, top at y -0.02 (foliage-2 flipped) |
| layer-4 foreground | grass-1, grass-2 | width over x -0.05..0.3 and 0.7..1.05, bottom at y 1.02 |

The trunks extend past the screen edge by 12% of the width, so the head parallax (factor 0.6) never shows their edge. The lantern slots sit at x 0.35 to 0.66 of the width and y 0.4 to 0.6 (the owner's layout, 2026-12-03), and the spirit spots at x 0.34 to 0.68 and y 0.2 to 0.5. The foliage ends above y 0.25, the grass starts below y 0.76 and the trunks end before x 0.11 of the width, so nothing in the foreground covers a slot at the largest hit radius (a test checks this with the delivered sizes).

Whisper Glade uses the same table, with its own trunks (the mirrored Lantern Glade trunks) and its placeholders for `glade2-ground` and `forest-fartrees-b`.

### 4.2 The reveal

`scene/reveal.ts` (pure): `revealTarget(rule)` is `(next - 1 + lightLevel(rule)) / 4` when `next > 0`, else 0. `stepReveal(prev, rule)` returns `max(prev, revealTarget(rule))`. The light level eases on the session's `sinceLitMs`, so the reveal is eased over `uiMinLightEaseMs` (at least 300 ms, garden-level Req 17.1), and Pause freezes it. `GardenStage` keeps the value in a ref, and `frameDataOf` passes it as `accentAlpha`. A unit test checks that the reveal never goes back across a full run of lantern steps.

### 4.3 The lanterns and the flicker test

Sizes here are in hit radii. Since 2026-12-03 the lanterns, the spirits and the path options have half the help level's hit radius (garden-level design, "Half-size targets"), so with the same numbers their images are half their former size. A lantern target carries `image` (`lantern-unlit` or `lantern-lit`, size 2.6 hit radii, pinned at the image point (0.5, 0.42), the middle of the lantern's head) and, when lit, `glow` (radius 1.15, 4 rings, alpha 0.18). `lanternColoursOf` and `setTargetColour` keep driving the light colour. Without art the placeholder disc is drawn as before.

The frame e2e looks for target containers as the children of the targets layer whose first child is a Graphics, not whose only child is one. The flicker e2e samples the glow beside the lantern, at 0.8 hit radii to the side of its centre, where the image is transparent. The reading there is the glow over the scene, so the test checks that the pixel is warm (red above blue) and that the change between two readings half a flicker cycle apart is within `2 × 0.15` of the light colour (garden-level Req 17.2).

## 5a. The themed interface (Req 5)

- **Tokens to CSS.** `ui/theme.ts` gains `boneMuted` and `lanternEmber` from the steering lines. `ui/theme.css` sets every `--marrow-*` value from a token (surface `night`, border `lanternWarm` at 35%, text `bone`, muted `boneMuted`, progress track `bone` at 25%) on `:root` and `.garden-theme`, and gives `html` and `body` the `night` background, so no screen shows the browser's white. `ui/fonts.css` holds the `@font-face` rules; Vite prefixes their root URLs with the base path.
- **The stage buttons (owner's request, 2026-12-03).** Every button of the stage ("Continue with help" with the "Want a hint?" offer, the keyboard buttons of the door, the echo objects and the replay, and Bloom's Stop and Line) sits in `.garden-toolbar`: one row on the left, 0.75rem from the edge and 6rem from the top, under the input label and below the title and instruction rows, so it never covers the centred line. The row never wraps; a narrow window scrolls it sideways. Its buttons are rounded glass: `surface-2` at 80% opacity with a 6 px blur, so the scene's colour shows through, an accent edge at 55%, a soft shadow, at least 44 px high, and the same focus ring. The full-screen icon stays in the bottom-right corner.
- **The panel recipe.** One class, `.garden-panel`, and the same rule on marrow's `.marrow-panel` from the app's stylesheet (marrow's components read only `--marrow-*`, and a glow has no property there, so the app styles the class; nothing under `packages/` changes). Buttons: `.garden-button` is the secondary look and `.garden-button--primary` the primary; marrow's `.marrow-button` takes the same rules. The focus ring is `outline: 3px solid lanternGlow; outline-offset: 2px` over a `night` box-shadow gap, on `:focus-visible` of every button.
- **The wisp and the ring.** `ui/wisp.ts` keeps a short trail of recent positions per pointer (a few points, dropped in Reduced motion) and returns `LayerItem`s; the camera layer and the simulated stage write them through refs, so no React render runs per frame. `ui/flameRing.ts` returns the one ring style (a conic gradient from `lanternWarm` to `lanternGlow` over a `bone` 25% track, masked to a ring), used by `cameraLayer` and by `DwellRing`.
- **Home.** A backdrop of three stacked images (`artCssOf`, placeholders while missing) under a `night` gradient, scaled 1.02 to 1.08 over 30 s in Full motion only; an empty `canvas[data-home-particles]`; the title; one `.garden-panel`. The entry is a CSS animation that Reduced motion turns off.
- **Home as a landing page (Req 5.9).** `Home.tsx` keeps the backdrop, the particle canvas, the title and the panel, and the page becomes a column that scrolls: the ticker strip; a hero with the title, two pills, and a row (wrapping under 880 px) of the panel and the teaser frame; the "How to play" section; the footer. The backdrop, the particles and the hero share one block, so the backdrop covers the hero and the page below it is `night`. The new lines live in `LANDING_COPY` in `copy/garden.ts`, beside `SCREEN_COPY`, under the same copy tests. The ticker is the list written twice in one track that moves by `translateX(-50%)`, hidden from assistive technology except once as a list. The teaser is a `figure` of stacked `div`s with `artCssOf` backgrounds (sky, ground, two lanterns lit and one unlit) and an `aria-label`; when the owner adds `public/media/demo.mp4`, a muted, looping `video` with `playsinline` takes its place (not part of this task). The card images are `<img alt="">` from `artUrlOf`-style URLs of `lantern-lit`, `spirit-gold` and `echo-orb`. Every animation of Home stays inside `@media (prefers-reduced-motion: no-preference)`.

## 5b. Ambient motion and particles (Req 6)

- **Image motion (world-view).** `ImageSpec.motion?: { group: string; pivot: Vec2 }`, where the pivot is a relative point of the drawn image. `FrameData.imageMotion?: Readonly<Record<string, ImageMotion>>` with `ImageMotion { rotation /* radians */; shift /* layer units, sideways */ }`. The Scene Manager keeps the moving sprites of each layer with their laid-out boxes, and each frame writes the group's rotation, pivot and shift to them; a group missing from the record is at rest. `SpriteLike` gains `rotation` and `pivot`; the Pixi adapter sets the texture anchor at the pivot (mirrored when flipped) and the position at the pivot point of the box, so a sprite at rest is laid out exactly as before.
- **The ambient clock (`scene/ambient.ts`, pure).** `ambientMotion(timeMs, motion, out)` writes the rotation and shift of every group into a record it is given (no allocation per frame). Each group is a sine with its own period (several seconds) and phase. Gentle halves amplitude and speed; Reduced keeps 0.25 of the amplitude at the Gentle speed. The time is the stage's session clock, so Pause, a hidden tab and the hold freeze it. The bands of `sceneSetup.ts` and `hallLayers.ts` name their group and pivot.
- **Particles (`ui/particles.ts`, pure, and a canvas in `GardenStage`).** A fixed pool of 16 fireflies and 16 motes, created once. Each lives near an anchor (a lit lantern on the screen, a lit candle) on a slow Lissajous curve of the session time, at 1.3 to 2.2 hit radii from it; a particle that would fall inside an active hit circle is not drawn. The canvas sits over the Pixi canvas and under the wisp and the rings, its pixel ratio at most 2, and it is cleared and redrawn each frame in Full and Gentle; in Reduced it is cleared once and left empty.
- **Home (`ui/homeParticles.ts`).** A pure field (`createField(width, height, random)`, `stepField(field, dtMs)`), and a hook in `Home` that runs it with `requestAnimationFrame`, rebuilds it on resize, stops while `document.hidden`, and does not start under `prefers-reduced-motion: reduce` (it listens for a change).

## 5. What does not change

There is no change to game rules, placement, dwell, the session machine, the layer table, the journey segments or any `requirements.md` other than this spec's own Req 5, whose criteria were written when task 2 started. Garden-level Req 22.1 stays true: no spec makes the owner's files. Garden-level design section 9 gets one line saying that G11 is closed by this spec's task 1.
