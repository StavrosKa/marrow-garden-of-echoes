// The Lantern Glade scene and the stage's logical frame share one frame (garden-level 6.8, design 2.8). The drawn
// lantern (its Pixi container, in screen units) and the hit centre the stage driver uses (drawnTargetsOf, shown as
// the DOM marker of each lantern) must be the same point on the host box, within one pixel, at a wide and a tall
// window. The host box itself must be 16:9.
import { expect, test, type Page } from '@playwright/test';
import { TUNING } from 'marrow/core';
import { TUNING as WORLD_TUNING } from 'world-view';
import { FLICKER } from '../../apps/garden-of-echoes/src/scene/flicker';

/** The part of Pixi's Application that this test reads. The hook below stores it; no app code does. */
interface PixiAppLike {
  readonly canvas: HTMLCanvasElement;
  readonly stage: unknown;
}

declare global {
  var __pixiApp: PixiAppLike | undefined;
}

/** The logical aspect of the play area (GardenStage.tsx ASPECT). */
const ASPECT = 16 / 9;
/** The largest allowed gap in CSS pixels between a drawn lantern and its hit centre. */
const ONE_PIXEL = 1;
const SIZES = [
  { name: 'wide', width: 1280, height: 720 },
  { name: 'tall', width: 800, height: 1200 },
] as const;

interface FrameReport {
  readonly host: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly drawn: readonly { readonly x: number; readonly y: number }[];
  readonly hitCentres: readonly { readonly x: number; readonly y: number }[];
}

async function readFrame(page: Page): Promise<FrameReport> {
  await page.waitForFunction(() => globalThis.__pixiApp !== undefined, null, { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-target]').length === 4, null, { timeout: 20000 });
  // Give the scene a few frames after its targets are set, so the containers hold the current positions.
  await page.waitForTimeout(500);
  return page.evaluate(() => {
    const app = globalThis.__pixiApp;
    if (app === undefined || app.canvas.parentElement === null) throw new Error('the Pixi application is not mounted');
    const canvasRect = app.canvas.getBoundingClientRect();
    const host = app.canvas.parentElement.getBoundingClientRect();
    // The lantern containers are the children of the targets layer: a Container whose first child is its Graphics (the disc
    // or the glow), followed by the lantern's sprite when the art has loaded (art-and-theme design 4.3), and whose parent
    // has four children.
    const drawn: { x: number; y: number }[] = [];
    const visit = (node: { children?: unknown[]; parent?: { children?: unknown[] } } & Record<string, unknown>): void => {
      const children = (node.children ?? []) as { constructor: { name: string } }[];
      if (children.length >= 1 && children.length <= 2 && children[0]?.constructor.name === 'Graphics' && node.parent?.children?.length === 4) {
        const global = (node as unknown as { getGlobalPosition: () => { x: number; y: number } }).getGlobalPosition();
        // A canvas pixel to CSS pixel, using the canvas's own scale.
        drawn.push({
          x: canvasRect.x + (global.x * canvasRect.width) / app.canvas.width,
          y: canvasRect.y + (global.y * canvasRect.height) / app.canvas.height,
        });
      }
      for (const child of children) visit(child as never);
    };
    visit(app.stage as Parameters<typeof visit>[0]);
    const hitCentres = [...document.querySelectorAll('[data-target]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    return {
      host: { x: host.x, y: host.y, width: host.width, height: host.height },
      drawn,
      hitCentres,
    };
  });
}

test.describe('Lantern Glade frame', () => {
  test.beforeEach(async ({ page }) => {
    // Test-only hook: Pixi calls this on every Application init (pixi.js globalHooks.mjs).
    await page.addInitScript(() => {
      (globalThis as unknown as { __PIXI_APP_INIT__: (app: unknown) => void }).__PIXI_APP_INIT__ = (app: unknown) => {
        globalThis.__pixiApp = app as PixiAppLike;
      };
    });
  });

  for (const size of SIZES) {
    test(`the drawn lanterns sit on their hit centres at a ${size.name} window`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/?start=lantern-glade');
      const frame = await readFrame(page);
      expect(frame.drawn.length, 'drawn lanterns').toBe(4);
      expect(frame.hitCentres.length, 'hit centres').toBe(4);
      const offsets = frame.drawn.map((drawn, index) => {
        const hit = frame.hitCentres[index];
        return hit === undefined ? null : { index, dx: drawn.x - hit.x, dy: drawn.y - hit.y };
      });
      console.log(`${size.name} ${frame.host.width}x${frame.host.height} offsets ${JSON.stringify(offsets)}`);
      // The host box is a 16:9 box, to within one pixel of its height.
      expect(Math.abs(frame.host.height - frame.host.width / ASPECT), 'host aspect').toBeLessThanOrEqual(ONE_PIXEL);
      frame.drawn.forEach((drawn, index) => {
        const hit = frame.hitCentres[index];
        expect(hit, `lantern ${index}`).toBeDefined();
        if (hit === undefined) return;
        expect(Math.abs(drawn.x - hit.x), `lantern ${index} x`).toBeLessThanOrEqual(ONE_PIXEL);
        expect(Math.abs(drawn.y - hit.y), `lantern ${index} y`).toBeLessThanOrEqual(ONE_PIXEL);
      });
    });
  }
});

test.describe('Lantern Glade head view (garden-level 11.7)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      (globalThis as unknown as { __PIXI_APP_INIT__: (app: unknown) => void }).__PIXI_APP_INIT__ = (app: unknown) => {
        globalThis.__pixiApp = app as PixiAppLike;
      };
    });
  });
  test('the head offset is -0.3, 0 and +0.3 at the left, centre and right of the play area, and the drawn and hit centres agree', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?start=lantern-glade');
    await page.waitForSelector('[data-target]', { timeout: 30000 });
    const play = await page.locator('.garden-play').boundingBox();
    if (play === null) throw new Error('the play area has no box');
    // The pointer stays near the bottom of the play area, below the lanterns, so no dwell holds the head (steering 8).
    const y = play.y + play.height * 0.95;
    const positions = [
      { label: 'left', x: play.x + 1, expected: -TUNING.simulatedHeadStrength },
      { label: 'centre', x: play.x + play.width / 2, expected: 0 },
      { label: 'right', x: play.x + play.width - 1, expected: TUNING.simulatedHeadStrength },
    ] as const;
    for (const position of positions) {
      await page.mouse.move(position.x, y, { steps: 2 });
      await page.waitForTimeout(TUNING.maxClockStepMs * 3);
      const headX = Number(await page.locator('main.garden-stage').getAttribute('data-head-x'));
      expect(Math.abs(headX - position.expected), `head offset at the ${position.label}`).toBeLessThanOrEqual(0.02);
      const frame = await readFrame(page);
      expect(frame.drawn.length, `drawn lanterns at the ${position.label}`).toBe(4);
      frame.drawn.forEach((drawn, index) => {
        const hit = frame.hitCentres[index];
        expect(hit, `lantern ${index} at the ${position.label}`).toBeDefined();
        if (hit === undefined) return;
        expect(Math.abs(drawn.x - hit.x), `lantern ${index} x at the ${position.label}`).toBeLessThanOrEqual(ONE_PIXEL);
        expect(Math.abs(drawn.y - hit.y), `lantern ${index} y at the ${position.label}`).toBeLessThanOrEqual(ONE_PIXEL);
      });
    }
  });
});

/**
 * The longest wait for one held lantern to light. The dwell counts session time, and the session clock moves at most
 * maxClockStepMs a frame, so at a slow headless frame rate (5 frames a second under SwiftShader) the dwell takes about 3 s
 * of wall time. This is a bound, not a timing claim.
 */
const LIGHT_BUDGET_MS = 30000;

/**
 * Lights the four lanterns with the mouse, in order, and waits until journey A has begun. Each lantern is the one with
 * data-active="yes", and the pointer stays on it until its data-lit is "yes", so a slow frame rate cannot make the next
 * pass hold the same lantern again. The pointer then moves to a corner between lanterns, so it does not dwell on the next
 * one by accident.
 */
async function lightLanterns(page: Page): Promise<void> {
  await page.waitForSelector('[data-target]', { timeout: 30000 });
  for (let lantern = 0; lantern < 4; lantern++) {
    const active = page.locator('[data-target][data-active="yes"]');
    await active.waitFor({ timeout: 30000 });
    const id = await active.getAttribute('data-target');
    const centre = await active.boundingBox();
    if (id === null || centre === null) throw new Error('the active lantern has no id or no box');
    await page.mouse.move(centre.x + centre.width / 2, centre.y + centre.height / 2, { steps: 4 });
    await page.waitForSelector(`[data-target="${id}"][data-lit="yes"]`, { timeout: LIGHT_BUDGET_MS });
    const box = await page.locator('.garden-play').boundingBox();
    if (box !== null) await page.mouse.move(box.x + box.width * 0.02, box.y + box.height * 0.02, { steps: 2 });
    await page.waitForTimeout(TUNING.maxClockStepMs * 2);
  }
}

/** Decodes two PNG screenshots in the page and returns the pixel at each sample point, as RGB, for both. */
async function pixelsAt(page: Page, first: Buffer, second: Buffer, points: readonly { x: number; y: number }[]): Promise<{ a: number[][]; b: number[][] }> {
  return page.evaluate(
    async ({ aData, bData, samples }) => {
      const decode = async (data: string): Promise<CanvasRenderingContext2D> => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (context === null) throw new Error('no 2d context');
        context.drawImage(image, 0, 0);
        return context;
      };
      const read = (context: CanvasRenderingContext2D, point: { x: number; y: number }): number[] => {
        const x = Math.floor(point.x * context.canvas.width);
        const y = Math.floor(point.y * context.canvas.height);
        const [r = 0, g = 0, b = 0] = context.getImageData(x, y, 1, 1).data;
        return [r, g, b];
      };
      const a = await decode(aData);
      const b = await decode(bData);
      return { a: samples.map((point) => read(a, point)), b: samples.map((point) => read(b, point)) };
    },
    { aData: first.toString('base64'), bData: second.toString('base64'), samples: points },
  );
}

/**
 * The budget of one arrival test. It covers four lanterns, the reward, the travel and the wait for the rebuilt scene. It is
 * a bound for a slow headless frame rate, not a timing claim: the timing claims read the session's own clock.
 */
const ARRIVAL_BUDGET_MS = 180000;

/** The colour of a lit lantern and the flicker bound (requirements 17.2): the light colour of lanternWarm (ui/theme.ts). */
const LIGHT_RGB = [0xf0, 0xa8, 0x40] as const;
const FLICKER_BOUND = 0.15;
/** A channel may round by one value when read from the screenshot. */
const PIXEL_TOLERANCE = 2;
/** Where the glow is read: 0.8 hit radii beside the lantern centre, as a share of the marker's width (2 r). */
const GLOW_SAMPLE_OFFSET = 0.4;

test.describe('lit lantern flicker (requirements 17.2, 17.3)', () => {
  test.setTimeout(ARRIVAL_BUDGET_MS);
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      (globalThis as unknown as { __PIXI_APP_INIT__: (app: unknown) => void }).__PIXI_APP_INIT__ = (app: unknown) => {
        globalThis.__pixiApp = app as PixiAppLike;
      };
    });
  });

  test('the glow of a lit lantern is warm, and changes by no more than the bound', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?start=lantern-glade');
    await page.waitForSelector('[data-target][data-active="yes"]', { timeout: 30000 });
    // Light the first lantern with the pointer, and hold it for the dwell.
    const first = await page.locator('[data-target][data-active="yes"]').boundingBox();
    if (first === null) throw new Error('the first lantern has no box');
    await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, { steps: 4 });
    await page.waitForSelector('[data-target="lantern-0"][data-lit="yes"]', { timeout: 30000 });
    // Let the light's ease finish (uiMinLightEaseMs) before the first reading, so the level is 1 (Req 17.1).
    await page.waitForTimeout(TUNING.uiMinLightEaseMs + TUNING.maxClockStepMs * 4);
    const target = await page.locator('[data-target="lantern-0"]').boundingBox();
    const play = await page.locator('.garden-play').boundingBox();
    if (target === null || play === null) throw new Error('the lantern or the play area has no box');
    // The lantern's image covers its centre, so the light is read in its glow beside it: 0.8 hit radii to the side of the
    // centre, where the image is transparent and the glow still reaches (art-and-theme design 4.3). The marker is 2 r wide.
    const sample = {
      x: (target.x + target.width / 2 + target.width * GLOW_SAMPLE_OFFSET - play.x) / play.width,
      y: (target.y + target.height / 2 - play.y) / play.height,
    };
    const firstShot = await page.locator('.garden-play').screenshot();
    // Half a cycle later the flicker is at the other end of its swing (the session clock is clamped, so the wait is a bound).
    await page.waitForTimeout(FLICKER.cycleMs / 2);
    const secondShot = await page.locator('.garden-play').screenshot();
    const { a, b } = await pixelsAt(page, firstShot, secondShot, [sample]);
    const pixelA = a[0] ?? [0, 0, 0];
    const pixelB = b[0] ?? [0, 0, 0];
    // The glow is the light colour at a low alpha over the scene, so the pixel is warm: red above blue.
    for (const [label, pixel] of [
      ['first', pixelA],
      ['second', pixelB],
    ] as const) {
      expect(pixel[0] ?? 0, `${label} reading is warm (red ${pixel[0]} above blue ${pixel[2]})`).toBeGreaterThan(pixel[2] ?? 0);
    }
    // The change between the two readings is within the bound: at most 30% of the light, from one end to the other.
    LIGHT_RGB.forEach((light, channel) => {
      const change = Math.abs((pixelA[channel] ?? 0) - (pixelB[channel] ?? 0));
      expect(change, `change of channel ${channel}`).toBeLessThanOrEqual(light * 2 * FLICKER_BOUND + PIXEL_TOLERANCE);
    });
  });
});

test.describe('Whisper Glade arrival (requirements 2.4, 2.5, 8.5)', () => {
  test.setTimeout(ARRIVAL_BUDGET_MS);
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      (globalThis as unknown as { __PIXI_APP_INIT__: (app: unknown) => void }).__PIXI_APP_INIT__ = (app: unknown) => {
        globalThis.__pixiApp = app as PixiAppLike;
      };
    });
  });

  test('the arrival backdrop differs from the Lantern Glade backdrop at the ground', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?start=lantern-glade');
    await page.waitForSelector('[data-target]', { timeout: 30000 });
    await page.waitForTimeout(TUNING.maxClockStepMs * 4);
    const before = await page.locator('.garden-play').screenshot();
    await lightLanterns(page);
    await page.waitForSelector('main[data-stage="whisper-glade"][data-phase="PLAYING"]', { timeout: 60000 });
    // The backdrop switches in the arrival frame; the scene is rebuilt a few frames later, so the screenshot waits for it.
    await page.waitForTimeout(TUNING.maxClockStepMs * 30);
    const after = await page.locator('.garden-play').screenshot();
    // Sample points in the ground band of the layer table (the lower part of the play area).
    const samples = [
      { x: 0.25, y: 0.9 },
      { x: 0.5, y: 0.9 },
      { x: 0.75, y: 0.9 },
    ];
    const { a, b } = await pixelsAt(page, before, after, samples);
    const differs = a.some((rgb, index) => rgb.some((value, channel) => value !== b[index]?.[channel]));
    expect(differs, `ground pixels before ${JSON.stringify(a)} after ${JSON.stringify(b)}`).toBe(true);
  });

  test.describe('under Reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the arrival is the cross-fade of the world-view tuning, not a journey', async ({ page }) => {
      test.setTimeout(ARRIVAL_BUDGET_MS);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto('/?start=lantern-glade');
      // The clock of the session is clamped per frame, so a slow headless frame rate stretches wall-clock time. The
      // check reads the travel's own clock (data-travel-ms and data-travel-length), which is the session time.
      await page.evaluate(() => {
        const log: { style: string; elapsed: number; length: number; phase: string }[] = [];
        (globalThis as unknown as { __travelLog: typeof log }).__travelLog = log;
        const main = document.querySelector('main.garden-stage');
        if (main === null) throw new Error('no stage element');
        const record = (): void => {
          log.push({
            style: main.getAttribute('data-travel-style') ?? '',
            elapsed: Number(main.getAttribute('data-travel-ms') ?? 0),
            length: Number(main.getAttribute('data-travel-length') ?? 0),
            phase: main.getAttribute('data-phase') ?? '',
          });
        };
        new MutationObserver(record).observe(main, { attributes: true, attributeFilter: ['data-travel-ms', 'data-phase'] });
        record();
      });
      await lightLanterns(page);
      await page.waitForSelector('main[data-stage="whisper-glade"][data-phase="PLAYING"]', { timeout: ARRIVAL_BUDGET_MS });
      const log = await page.evaluate(() => (globalThis as unknown as { __travelLog: { style: string; elapsed: number; length: number; phase: string }[] }).__travelLog);
      const travelling = log.filter((entry) => entry.phase === 'TRAVELLING');
      expect(travelling.length, 'the travel was seen').toBeGreaterThan(0);
      for (const entry of travelling) {
        expect(entry.style, 'the travel is a cross-fade, not a move').toBe('fade');
        expect(entry.length, 'the cross-fade lasts crossFadeMs').toBe(WORLD_TUNING.crossFadeMs);
      }
      const last = travelling[travelling.length - 1];
      expect(Math.abs((last?.elapsed ?? 0) - WORLD_TUNING.crossFadeMs)).toBeLessThanOrEqual(TUNING.maxClockStepMs * 2);
    });
  });
});
