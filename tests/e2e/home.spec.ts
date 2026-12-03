// The themed Home in a real browser (art-and-theme Req 5.1, 5.8): the title and both buttons are on screen and inside the window
// at a phone width and a desktop width, with no page scroll sideways, and no request goes to a font host. Home is a page that
// scrolls (Req 5.9), and at 1280 x 720 the Start button is on screen without scrolling.
import { expect, test } from '@playwright/test';
import { copy } from '../../apps/garden-of-echoes/src/copy';
import { GARDEN_COPY } from '../../apps/garden-of-echoes/src/copy/garden';

for (const size of [
  { width: 360, height: 740 },
  { width: 1280, height: 720 },
]) {
  test(`Home at ${size.width} px shows the title and both buttons inside the window, with fonts from the app only`, async ({ page }) => {
    const fontHosts: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (/fonts\.(googleapis|gstatic)\.com/.test(url)) fontHosts.push(url);
    });
    await page.setViewportSize(size);
    await page.goto('/');
    const title = page.getByRole('heading', { level: 1, name: copy.appName });
    const start = page.getByRole('button', { name: GARDEN_COPY.home.start });
    const noCamera = page.getByRole('button', { name: GARDEN_COPY.home.noCamera });
    for (const element of [title, start, noCamera]) {
      await expect(element).toBeVisible();
      const box = await element.boundingBox();
      expect(box, 'a bounding box').not.toBeNull();
      if (box === null) continue;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    }
    if (size.width >= 1280) {
      const startBox = await start.boundingBox();
      expect(startBox, 'a bounding box').not.toBeNull();
      if (startBox !== null) expect(startBox.y + startBox.height).toBeLessThanOrEqual(size.height);
    }
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sideways).toBeLessThanOrEqual(0);
    await page.evaluate(() => document.fonts.ready);
    expect(fontHosts).toEqual([]);
  });
}
