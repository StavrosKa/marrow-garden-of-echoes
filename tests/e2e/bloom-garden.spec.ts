// Bloom in the browser (bloom-garden task 7.3; requirements 3, 6, 9.3). From ?start=bloom, in simulated input with Reduced motion
// and the audio muted, the pointer holds Draw, draws an arc across the drawing area, leaves it, holds "Save my garden", and the
// page is reloaded. The same plant is there after the reload: the test compares the plant's test hooks (data-points), not a
// screenshot. No test requests the camera: getUserMedia is replaced by a counter that refuses.
import { expect, test, type Page } from '@playwright/test';
import { GARDEN_COPY } from '../../apps/garden-of-echoes/src/copy/garden';

const SETTINGS_KEY = 'garden-of-echoes.settings';
const GARDEN_KEY = 'marrow.gardenOfEchoes.garden';
const TEST_TIMEOUT_MS = 240_000;
/**
 * A hold waits at most this long. The dwell counts at most 100 ms of each frame (marrow maxClockStepMs), so a slow headless frame
 * rate stretches the 1.5 s dwell in wall time; this is a bound for that, not a timing claim.
 */
const HOLD_BUDGET_MS = 45_000;
/**
 * The longest wait for one marker's box. Finding the marker and reading its box are two round trips to the page, and under
 * SwiftShader each takes about 150 ms while the page draws, so a bound of a few steps timed out with the marker on screen.
 * A marker that is really missing still only costs this wait, inside HOLD_BUDGET_MS. A bound, not a timing claim.
 */
const MARKER_BUDGET_MS = 5_000;
const STEP_MS = 60;
/** The arc, in shares of the drawing area: across it and up through the middle. */
const ARC = Array.from({ length: 14 }, (_, i) => {
  const t = i / 13;
  return { x: 0.1 + 0.8 * t, y: 0.75 - 0.5 * Math.sin(Math.PI * t) };
});

async function prepare(page: Page): Promise<void> {
  await page.addInitScript((settingsKey: string) => {
    const probe = globalThis as unknown as { __cameraRequests: number };
    probe.__cameraRequests = 0;
    const devices = navigator.mediaDevices;
    if (devices !== undefined) {
      devices.getUserMedia = () => {
        probe.__cameraRequests += 1;
        return Promise.reject(new DOMException('The camera is blocked in this test.', 'NotAllowedError'));
      };
    }
    globalThis.localStorage.setItem(settingsKey, JSON.stringify({ version: 1, mute: true }));
  }, SETTINGS_KEY);
}

const instruction = (page: Page): Promise<string> => page.locator('.garden-instruction').innerText();

/** A corner of the play area, outside every control and the drawing area. */
async function park(page: Page): Promise<void> {
  const box = await page.locator('.garden-play').boundingBox();
  if (box === null) throw new Error('no play area');
  await page.mouse.move(box.x + box.width * 0.02, box.y + box.height * 0.02);
}

/** Holds the pointer on a control, following its marker, until the line reads `line`. */
async function holdUntilLine(page: Page, target: string, line: string): Promise<void> {
  const deadline = Date.now() + HOLD_BUDGET_MS;
  let nudge = 0;
  while ((await instruction(page)) !== line) {
    if (Date.now() > deadline) throw new Error(`"${line}" did not show while holding ${target}; the line is "${await instruction(page)}"`);
    // The control can change in the frame between two reads (Draw becomes Stop), so a missing marker is not an error: the
    // loop reads the line again.
    const marker = page.locator(`[data-target="${target}"][data-active="yes"]`);
    const box = await marker.first().boundingBox({ timeout: MARKER_BUDGET_MS }).catch(() => null);
    if (box !== null) {
      nudge = 1 - nudge;
      await page.mouse.move(box.x + box.width / 2 + nudge, box.y + box.height / 2);
    }
    await page.waitForTimeout(STEP_MS);
  }
}

async function cameraRequests(page: Page): Promise<number> {
  return page.evaluate(() => (globalThis as unknown as { __cameraRequests: number }).__cameraRequests);
}

test.describe('Bloom: draw, save, reload (bloom-garden requirements 3, 6, 9.3)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('?start=bloom: a drawn arc grows one plant; after Save and a reload the same plant is there', async ({ page }) => {
    test.setTimeout(TEST_TIMEOUT_MS);
    await prepare(page);
    await page.goto('/?start=bloom');
    await expect(page.locator('[data-target="bloom:draw"][data-active="yes"]')).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('[data-testid="plant"]')).toHaveCount(0);

    await holdUntilLine(page, 'bloom:draw', GARDEN_COPY.bloom.drawing);
    await park(page);
    await page.waitForTimeout(STEP_MS * 2);

    const area = await page.locator('[data-bloom="area"]').boundingBox();
    if (area === null) throw new Error('no drawing area');
    for (const p of ARC) {
      await page.mouse.move(area.x + area.width * p.x, area.y + area.height * p.y);
      await page.waitForTimeout(STEP_MS);
    }
    await park(page);
    await expect(page.locator('[data-testid="plant"]')).toHaveCount(1, { timeout: 10_000 });
    const points = await page.locator('[data-testid="plant"]').getAttribute('data-points');
    expect(points?.split(' ').length ?? 0).toBeGreaterThanOrEqual(2);

    await holdUntilLine(page, 'bloom:save', GARDEN_COPY.bloom.saved);
    await expect(page.locator('main.garden-stage')).toHaveAttribute('data-phase', 'SAVED');
    expect(await page.evaluate((key) => localStorage.getItem(key), GARDEN_KEY)).not.toBeNull();

    await page.reload();
    await expect(page.locator('[data-testid="plant"]')).toHaveCount(1, { timeout: 30_000 });
    await expect(page.locator('[data-testid="plant"]')).toHaveAttribute('data-points', points ?? '');
    await expect(page.locator('[data-testid="plant"]')).toHaveAttribute('data-grow', '1.0000');
    expect(await cameraRequests(page)).toBe(0);
  });
});
