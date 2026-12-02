// The full-screen buttons in a real browser. On Home the text button puts the page in full screen and the game starts in
// it. On Pause it enters full screen, the game goes on after Resume, and "Exit full screen" leaves it. The corner icon is in
// the bottom-right corner of Home and of the stage, and toggles full screen while the game runs. Simulated input only: the
// camera is replaced by a refusal, and the sound is muted in the stored settings.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { GARDEN_COPY, SCREEN_COPY } from '../../apps/garden-of-echoes/src/copy/garden';

const SHORT_TIMEOUT_MS = 60_000;
/** The settings key of the app: the store's prefix, then the store's key name (garden-of-echoes/settings). */
const SETTINGS_KEY = 'garden-of-echoes.settings';

async function prepare(page: Page): Promise<void> {
  await page.addInitScript((settingsKey: string) => {
    const devices = navigator.mediaDevices;
    if (devices !== undefined) {
      devices.getUserMedia = () => Promise.reject(new DOMException('The camera is blocked in this test.', 'NotAllowedError'));
    }
    globalThis.localStorage.setItem(settingsKey, JSON.stringify({ version: 1, mute: true }));
  }, SETTINGS_KEY);
}

function fullscreen(page: Page): Promise<boolean> {
  return page.evaluate(() => document.fullscreenElement !== null);
}

/** The game runs: the stage is on screen with no Pause over it, and its instruction line shows a line. */
async function expectGameRunning(page: Page): Promise<void> {
  await expect(page.locator('main.garden-stage')).toBeVisible({ timeout: SHORT_TIMEOUT_MS });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.garden-instruction')).not.toHaveText('', { timeout: SHORT_TIMEOUT_MS });
}

test.describe('Full screen', () => {
  test.setTimeout(SHORT_TIMEOUT_MS);

  test('Home: "Full screen" puts the page in full screen, and the game starts in it', async ({ page }) => {
    await prepare(page);
    await page.goto('/');
    const panel = page.locator('.garden-home__panel');
    await panel.getByRole('button', { name: SCREEN_COPY.full }).click();
    await expect.poll(() => fullscreen(page)).toBe(true);
    await expect(panel.getByRole('button', { name: SCREEN_COPY.exitFull })).toBeVisible();
    await page.getByRole('button', { name: GARDEN_COPY.home.noCamera }).click();
    await expectGameRunning(page);
    expect(await fullscreen(page)).toBe(true);
  });

  test('Pause: "Full screen" enters it, the game goes on after Resume, and "Exit full screen" leaves it', async ({ page }) => {
    await prepare(page);
    await page.goto('/?start=lantern-glade');
    await expect(page.locator('main.garden-stage')).toBeVisible({ timeout: SHORT_TIMEOUT_MS });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: SCREEN_COPY.full }).click();
    await expect.poll(() => fullscreen(page)).toBe(true);
    await expect(page.getByRole('dialog').getByRole('button', { name: SCREEN_COPY.exitFull })).toBeVisible();

    await page.getByRole('button', { name: GARDEN_COPY.pause.resume }).click();
    await expectGameRunning(page);
    expect(await fullscreen(page)).toBe(true);

    // The Pause screen is opened with the stage's own key handler; a test's Escape reaches the page even in full screen.
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: SCREEN_COPY.exitFull }).click();
    await expect.poll(() => fullscreen(page)).toBe(false);
    await expect(page.getByRole('dialog').getByRole('button', { name: SCREEN_COPY.full })).toBeVisible();
    await page.getByRole('button', { name: GARDEN_COPY.pause.resume }).click();
    await expectGameRunning(page);
  });

  test('Corner icon: in the bottom-right corner of Home and the stage, and it toggles full screen while the game runs', async ({ page }) => {
    await prepare(page);
    await page.goto('/');
    const corner = page.locator('[data-fullscreen-corner]');
    await expectInCorner(page, corner);
    await page.getByRole('button', { name: GARDEN_COPY.home.noCamera }).click();
    await expectGameRunning(page);
    await expectInCorner(page, corner);
    await corner.click();
    await expect.poll(() => fullscreen(page)).toBe(true);
    await expect(corner).toHaveAccessibleName(SCREEN_COPY.exitFull);
    await expectGameRunning(page);
    await corner.click();
    await expect.poll(() => fullscreen(page)).toBe(false);
    await expect(corner).toHaveAccessibleName(SCREEN_COPY.full);
    await expectGameRunning(page);
  });
});

/** The corner icon is visible, at least 44 px, and its box ends within 24 px of the window's right and bottom edges. */
async function expectInCorner(page: Page, corner: Locator): Promise<void> {
  await expect(corner).toBeVisible();
  const box = await corner.boundingBox();
  const view = page.viewportSize();
  expect(box, 'a bounding box').not.toBeNull();
  expect(view, 'a viewport').not.toBeNull();
  if (box === null || view === null) return;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(view.width - (box.x + box.width)).toBeLessThanOrEqual(24);
  expect(view.height - (box.y + box.height)).toBeLessThanOrEqual(24);
}
