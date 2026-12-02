// The art store (art-and-theme Req 3.2-3.4; design 3). The browser side of the registry: it loads each delivered file
// once, derives its grey version on a canvas, and answers artOf(name) synchronously. A missing, failed or not yet loaded
// file answers undefined, so the caller keeps its placeholder. A failure logs one warning and never stops the game.
import { ART_TUNING } from '../session/tuning';
import { GREY_TOKENS, theme } from '../ui/theme';
import { ART_NAMES, artEntry, artUrl, DELIVERED, hasGrey, type ArtName } from './artRegistry';
import { greyPixels, rgbOf } from './greyRamp';

/** A loaded image as the scene draws it: the coloured source, its grey version when it has one, its size and flip. */
export interface ArtImage {
  readonly colour: CanvasImageSource;
  readonly grey: CanvasImageSource | undefined;
  readonly width: number;
  readonly height: number;
  readonly flipX: boolean;
}

interface Loaded {
  readonly colour: HTMLImageElement;
  readonly grey: HTMLCanvasElement | undefined;
}

/**
 * The wash colour of the grey version: night2 of art-and-motion.md ("Palette and type", the night row). It is kept here and
 * not in ui/theme.ts, because a night2 token there would turn on the night2 fill of the forest's layer-1 and hide the sky
 * (owner's decision, 2026-11-29). A test checks it against the steering line.
 */
export const GREY_WASH_HEX = '#142257';

const loaded = new Map<ArtName, Loaded>();
let ready: Promise<void> | undefined;

/** The grey version of an image on a new canvas, or undefined when the browser gives no 2D context. */
function deriveGrey(image: HTMLImageElement): HTMLCanvasElement | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) return undefined;
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, canvas.width, canvas.height);
  greyPixels(data.data, GREY_TOKENS.map((token) => rgbOf(theme[token])), rgbOf(GREY_WASH_HEX), ART_TUNING.greyWash);
  context.putImageData(data, 0, 0);
  return canvas;
}

async function loadOne(basePath: string, name: ArtName): Promise<void> {
  const image = new Image();
  image.decoding = 'async';
  image.src = artUrl(basePath, name);
  try {
    await image.decode();
    loaded.set(name, { colour: image, grey: hasGrey(name) ? deriveGrey(image) : undefined });
  } catch (error) {
    console.warn(`art: ${name} did not load; its placeholder stays`, error);
  }
}

/** Starts loading every delivered file, once. Later calls return the same promise. */
export function startArtLoading(basePath: string): Promise<void> {
  if (ready === undefined) {
    ready = Promise.all([...DELIVERED].map((name) => loadOne(basePath, name))).then(() => undefined);
  }
  return ready;
}

/** Resolves when every file has loaded or failed, or after `waitMs`, whichever is first. Never rejects. */
export function artReady(waitMs: number = ART_TUNING.artWaitMs): Promise<void> {
  if (ready === undefined) return Promise.resolve();
  return Promise.race([ready, new Promise<void>((resolve) => setTimeout(resolve, waitMs))]);
}

/** The image of a name now: its own file, or the file it reuses (flipped), or undefined (the placeholder). */
export function artOf(name: ArtName): ArtImage | undefined {
  const entry = artEntry(name);
  if (entry.kind === 'none') return undefined;
  const source = loaded.get(entry.kind === 'file' ? name : entry.of);
  if (source === undefined) return undefined;
  return {
    colour: source.colour,
    grey: source.grey,
    width: source.colour.naturalWidth,
    height: source.colour.naturalHeight,
    flipX: entry.kind === 'reuse' ? entry.flipX : false,
  };
}

/**
 * The coloured file of a name as a CSS url(), for the art drawn in the DOM (hallDecor), with its pixel size; undefined until
 * it has loaded, so the caller keeps its placeholder. A reused name has no URL of its own (no DOM art reuses a file).
 */
export function artCssOf(name: ArtName): { readonly url: string; readonly width: number; readonly height: number } | undefined {
  if (artEntry(name).kind !== 'file') return undefined;
  const source = loaded.get(name);
  if (source === undefined) return undefined;
  return { url: `url("${source.colour.src}")`, width: source.colour.naturalWidth, height: source.colour.naturalHeight };
}

/** Every name, for tests and the debug panel. */
export const ALL_ART_NAMES: readonly ArtName[] = ART_NAMES;
