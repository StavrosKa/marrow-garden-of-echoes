// The full-screen button in a real browser: on Home it puts the page in full screen and the game starts in it, and on Pause it
// enters full screen, the game goes on after Resume, and "Exit full screen" leaves it. Simulated input only: the camera is
// replaced by a refusal, and the sound is muted in the stored settings.
import { expect, test, type Page } from '@playwright/test';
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
    await page.getByRole('button', { name: SCREEN_COPY.full }).click();
    await expect.poll(() => fullscreen(page)).toBe(true);
    await expect(page.getByRole('button', { name: SCREEN_COPY.exitFull })).toBeVisible();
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
});
