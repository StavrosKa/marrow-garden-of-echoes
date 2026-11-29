# Requirements: art-and-theme

> Written with Claude Code (Opus 5.5), not Kiro: the project's Kiro credits ran out on 2026-11-29 (see `docs/kiro-journal.md`). It follows the format of the Kiro specs in this folder.

## Introduction

Garden-level puts final art, the themed interface and ambient particles out of its scope (garden-level `requirements.md`, line 19). This spec brings in the owner's art files and the themed interface for every screen and stage of level 1. The hall interior and Bloom art belong to the hall-level and bloom-garden specs.

Nothing in this spec draws, generates or edits art (`art-and-motion.md`, "Look"). It loads, converts the format of, places, layers, blends and animates the owner's own files, and it styles the interface from the theme tokens. The one derived image is the grey version of a coloured file (`art-and-motion.md`, "Uncoloured versions").

## Glossary

- **Art file**: an image from the list in `art-and-motion.md`, "Art files", made by the owner.
- **Registry**: the table that maps each art file name to what the app draws for it.
- **Grey version**: the uncoloured image derived from an art file at load time.
- **Reveal**: the value from 0 to 1 that blends the grey version into the coloured file.

## Requirement 1: an image port in world-view

**User story:** As the app, I want to draw images through world-view's Scene Manager, so that the art can sit in the same layers and frame as the targets.

1. The `world-view/pixi` entry point SHALL accept images in a layer spec and on a target, as an additive change. Every existing caller, test and the world playground SHALL compile and pass unchanged.
2. A layer image SHALL have its bounds in the unit coordinates of the shapes, a fit (`stretch`, `width`, `height` or `cover`), an anchor point, an optional horizontal flip, and a group (base or accent), as shapes have.
3. Images in the accent group SHALL take `FrameData.accentAlpha` each frame, as accent shapes do.
4. A target image SHALL be drawn at a size that is a multiple of the target's hit radius, and it SHALL be pinned at a fixed point of the image to the target's drawn position. The hit circle and the drawn position SHALL still come from one `targetScreen` call (garden-level 6.8).
5. A target MAY have a glow: a few concentric discs in its colour at a low alpha behind its image. `setTargetColour` SHALL redraw the glow in the new colour.
6. A layer image SHALL be laid out again when the aspect changes, as the shapes are redrawn.
7. world-view SHALL take an image as an opaque source with its pixel size. It SHALL NOT load files or know the app's file names.

## Requirement 2: the owner's files in the app

**User story:** As the owner, I want my files served from the app at a small size, with their licence lines, so that the public repository is complete and the page loads quickly.

1. Each delivered art file SHALL be converted once, on the owner's machine, from the PNG in `art/incoming` to WebP (quality 85, alpha kept) in `apps/garden-of-echoes/public/art/<name>.webp`, by a script in `scripts/`. Nothing SHALL run at build time or in CI. The PNG masters SHALL stay in `art/incoming` (gitignored).
2. `docs/licenses.md` SHALL have one line per shipped file: name, date, tool and model, job id, prompt reference, sizes, the owner as maker, and the local conversion.
3. `tests/no-image-files.test.ts` SHALL allow exactly the files `apps/garden-of-echoes/public/art/<name>.webp` whose name is an art file name. Every other image under the app SHALL still fail.
4. File URLs SHALL be built from `import.meta.env.BASE_URL`.

## Requirement 3: the registry and the grey version

**User story:** As a stage, I want to ask for a sprite by its file name and never care whether the file exists, so that art can arrive late without code changes in the stages (garden-level Req 22.4).

1. The registry SHALL map every art file name to one of: its own file, another file with a horizontal flip, or nothing.
2. Until a file loads, or if it fails, `spriteSlot` SHALL return today's placeholder, and a failed file SHALL log one console warning and never stop the game.
3. The art SHALL start loading when the app starts. A stage scene SHALL wait for it for at most a tuned time before it is built.
4. For every forest file, the app SHALL derive the grey version once at load time: the luminance of each pixel's sRGB values SHALL be placed on the grey ramp of `ui/theme.ts` (piecewise linear, darkest to lightest) and mixed with `night2` by a small wash amount. Alpha SHALL be unchanged. Targets SHALL have no grey version. The grey version SHALL never be saved as a file.

## Requirement 4: the Lantern Glade art and the colour reveal

**User story:** As a player, I want the dead grey glade to take on colour as I light the lanterns, so that my progress is visible in the world.

1. The Lantern Glade SHALL draw the 11 delivered files in the five layers of `forestLayers.ts`. The layer table and every journey check SHALL stay unchanged.
2. Fog SHALL sit behind the interaction layer. Foliage and grass SHALL sit in the foreground layer outside the middle band, and SHALL never cover a lantern slot.
3. Each forest file SHALL be drawn twice: the grey version in the base group and the coloured file in the accent group.
4. The reveal SHALL be the lit share of the four lanterns, with the newest lantern's share eased by its light level (garden-level Req 4.3, 17.1). It SHALL never go back, and it SHALL run on the session clock, so Pause and the tracking hold freeze it.
5. The Whisper Glade SHALL keep the reveal the Lantern Glade reached. Its trunks SHALL be the Lantern Glade trunks, mirrored and swapped. Its own missing files SHALL stay placeholders.
6. The lanterns SHALL be drawn with `lantern-unlit` and `lantern-lit`. A lit lantern SHALL have a glow in its light colour, flickering as garden-level Req 17.2 and 17.3 say.

**Note on the reveal.** `art-and-motion.md` describes the core reveal as a coloured patch around each completed target. This spec uses one reveal value for the whole glade, which reaches full colour at the fourth lantern. It needs no masks, and the progress is the same. The patch is left as a possible later refinement.

## Requirement 5: the themed interface (task 2)

Task 2 dresses every screen as `art-and-motion.md` says in "The interface is part of the costume" and "Palette and type": fonts, candle-lit panels, buttons and focus ring, the will-o'-the-wisp pointer, the flame dwell ring, the Home screen and the level titles. Its acceptance criteria are written when task 2 starts.

## Requirement 6: ambient motion (task 3)

Task 3 adds the core ambient motion of the forest within the motion budget, plus fireflies and dust as particles in a canvas. Pause, a hidden tab and the tracking hold freeze it. Reduced motion turns it off.
