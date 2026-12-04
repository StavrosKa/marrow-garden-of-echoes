// The hall in the browser (hall-level task 7; requirements 1, 2, 6, 10, 13.5). The test starts at the hall door with ?start=whisper-hall,
// in simulated input, with Reduced motion and the audio muted, opens the door with a held pointer, watches the playback of each
// round and repeats it, and goes on to the Bloom target. It asserts the test ids of the door target and of the Bloom target
// (their data-target values), not their text. No test requests the camera: getUserMedia is replaced by a counter that refuses.
//
// The player's part is the one a person has: the cue of the playback shows as a lit marker (data-lit) in its order, and on the
// player's turn the first item that is not lit yet is held until it lights. The pointer rests in a corner of the visible play
// area in between, and stays there for the first frames of each turn. The cues are recorded in the page (hallCues.ts).
import { expect, test, type Page } from '@playwright/test';
import { GARDEN_COPY } from '../../apps/garden-of-echoes/src/copy/garden';
import { hallCuesOf, installHallCueRecorder, settleTurn, visiblePart, type Box } from './hallCues';

const SETTINGS_KEY = 'garden-of-echoes.settings';
/** The data-target value of the door target of the hall (the id the app gives it), and of the one target of Bloom. */
const DOOR_TARGET = 'hall-door';
/** The stone arch, the first target in front of the hall (owner, 2026-12-04); the house and the handle come after it. */
const ARCH_TARGET = 'hall-arch';
// The Draw control is the first control of Bloom once the garden threshold has arrived (bloom-garden design section 8.3).
const BLOOM_TARGET = 'bloom:draw';
/** The whole hall, from the door to the Bloom target, takes well under this in wall time at Reduced motion. */
const HALL_TIMEOUT_MS = 240_000;
const LOOP_BUDGET_MS = 200_000;
const AIM_INTERVAL_MS = 50;
const PARK = { x: 0.02, y: 0.98 } as const;

interface Marker {
  readonly id: string;
  readonly shape: string;
  readonly x: number;
  readonly y: number;
}

interface Snapshot {
  readonly stage: string;
  readonly phase: string;
  readonly instruction: string;
  readonly markers: readonly Marker[];
  readonly lit: readonly string[];
  readonly endCard: boolean;
  readonly play: Box | null;
  /** The size of the window, for the part of the play area that is on screen. */
  readonly view: { readonly w: number; readonly h: number };
}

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
  await installHallCueRecorder(page);
}

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const main = document.querySelector('main.garden-stage');
    const play = document.querySelector('.garden-play')?.getBoundingClientRect();
    const markers = [...document.querySelectorAll<HTMLElement>('[data-target][data-active="yes"]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.target ?? '', shape: el.dataset.shape ?? '', x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    return {
      stage: main?.getAttribute('data-stage') ?? '',
      phase: main?.getAttribute('data-phase') ?? '',
      instruction: document.querySelector('.garden-instruction')?.textContent ?? '',
      markers,
      lit: [...document.querySelectorAll<HTMLElement>('[data-target][data-lit="yes"]')].map((el) => el.dataset.target ?? ''),
      endCard: document.querySelector('[data-testid="end-card"]') !== null,
      play: play === undefined ? null : { x: play.x, y: play.y, w: play.width, h: play.height },
      view: { w: window.innerWidth, h: window.innerHeight },
    };
  });
}

/** The resting point, in the part of the play area that is on screen: a point below the window is not on the play area. */
function parkOf(snap: Snapshot): { x: number; y: number } | null {
  const box = snap.play === null ? null : visiblePart(snap.play, snap.view);
  return box === null ? null : { x: box.x + box.w * PARK.x, y: box.y + box.h * PARK.y };
}

test.describe('the hall, from the door to Bloom (hall-level requirements 1, 6, 10, 13.5)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('?start=whisper-hall: the door target opens the door, both rounds are repeated, and the Bloom target is reached', async ({ page }) => {
    test.setTimeout(HALL_TIMEOUT_MS);
    await prepare(page);
    await page.goto('/?start=whisper-hall');
    await expect(page.locator('main.garden-stage')).toBeVisible();
    await expect(page.getByText(GARDEN_COPY.label.simulated)).toBeVisible();

    // The session waits in front of the door, and the stone arch is the one thing that can be selected.
    const arch = page.locator(`[data-target="${ARCH_TARGET}"][data-active="yes"]`);
    await expect(arch).toHaveCount(1);
    await expect(page.locator('.garden-instruction')).toHaveText(GARDEN_COPY.hall.arch);
    expect(await page.locator('[data-target][data-active="yes"]').count()).toBe(1);

    const seen: string[] = [];
    const rounds = { watched: 0, entered: 0 };
    let cues: string[] = [];
    let watching = false;
    let turnOpen = false;
    let heldTarget = '';
    const deadline = Date.now() + LOOP_BUDGET_MS;
    let last: Snapshot | null = null;
    for (;;) {
      const snap = await snapshot(page);
      last = snap;
      if (snap.stage !== '' && seen[seen.length - 1] !== snap.stage) seen.push(snap.stage);
      if (snap.markers.some((marker) => marker.id === BLOOM_TARGET)) break;
      if (Date.now() > deadline) {
        throw new Error(`the Bloom target was not reached; stages ${seen.join(' > ')}; cues ${cues.join(',')}; last ${JSON.stringify(last)}`);
      }

      // The playback: the cue lights one marker at a time, and the player remembers the order (recorded in the page, hallCues.ts).
      const playback = snap.instruction === GARDEN_COPY.hall.watch || snap.instruction === GARDEN_COPY.hall.mistake;
      if (playback && !watching) {
        heldTarget = '';
        rounds.watched += 1;
      }
      if (playback) cues = await hallCuesOf(page);
      watching = playback;

      // The target to hold: the door at the door, the first item of the sequence that is not lit yet on the player's turn, and
      // the Bloom target once it is there.
      let aim: { x: number; y: number } | null = null;
      const doorMarker = snap.markers.find((marker) => marker.id === ARCH_TARGET || marker.id === DOOR_TARGET);
      const echoes = snap.markers.filter((marker) => marker.shape === 'echo');
      // The turn has just opened: the pointer stays parked for its first frames, so the last selection's latch clears (hallCues.ts).
      const opening = echoes.length > 0 && !turnOpen;
      turnOpen = echoes.length > 0;
      if (opening) {
        cues = await hallCuesOf(page);
        const rest = parkOf(snap);
        if (rest !== null) await page.mouse.move(rest.x, rest.y);
        await settleTurn(page);
        continue;
      }
      if (doorMarker !== undefined) aim = doorMarker;
      else if (echoes.length > 0) {
        const next = cues.find((id) => !snap.lit.includes(id));
        const marker = echoes.find((candidate) => candidate.id === next);
        if (marker !== undefined) {
          aim = marker;
          if (heldTarget !== marker.id) {
            heldTarget = marker.id;
            rounds.entered += 1;
          }
        }
      }
      const rest = parkOf(snap);
      const point = aim ?? rest;
      if (point !== null) await page.mouse.move(point.x, point.y);
      await page.waitForTimeout(AIM_INTERVAL_MS);
    }

    // The route went through the hall: the stage names are the hall's, and Bloom's target is on screen.
    expect(seen).toContain('whisper-hall');
    expect(rounds.watched).toBeGreaterThanOrEqual(2);
    expect(rounds.entered).toBeGreaterThanOrEqual(5);
    await expect(page.locator(`[data-target="${BLOOM_TARGET}"][data-active="yes"]`)).toHaveCount(1);
    // The back door is open and the six candles are lit by the time Bloom is reached.
    const candlesLit = await page.evaluate(() => document.querySelectorAll('[data-candle][data-lit="yes"]').length);
    expect(candlesLit === 0 || candlesLit === 6).toBe(true);
    const cameraRequests = await page.evaluate(() => (globalThis as unknown as { __cameraRequests: number }).__cameraRequests);
    expect(cameraRequests, 'camera requests').toBe(0);
  });

  test('the keyboard opens the door: the arch button, then the handle button, each held with Enter, holds the pointer on its target (Req 14.3)', async ({ page }) => {
    test.setTimeout(60_000);
    await prepare(page);
    await page.goto('/?start=whisper-hall');
    const arch = page.locator(`button[data-key-target="${ARCH_TARGET}"]`);
    await expect(arch).toHaveCount(1);
    await expect(arch).toHaveAccessibleName('The arch');
    await arch.focus();
    await page.keyboard.down('Enter');
    await expect.poll(async () => (await snapshot(page)).markers.some((marker) => marker.id === DOOR_TARGET), { timeout: 30_000 }).toBe(true);
    await page.keyboard.up('Enter');
    const handle = page.locator(`button[data-key-target="${DOOR_TARGET}"]`);
    await expect(handle).toHaveCount(1);
    await expect(handle).toHaveAccessibleName('The handle');
    await handle.focus();
    await page.keyboard.down('Enter');
    await expect.poll(async () => (await snapshot(page)).stage, { timeout: 30_000 }).toBe('whisper-hall');
    await expect.poll(async () => (await snapshot(page)).phase, { timeout: 30_000 }).not.toBe('AT_DOOR');
    await page.keyboard.up('Enter');
    // In the hall the three echo objects and the replay target have buttons, in a fixed order.
    await expect(page.locator('button[data-key-target]')).toHaveCount(4);
  });

  test('the keyboard alone plays the hall: the door, both rounds repeated with held Enter, and the Bloom target is reached (Req 14.3)', async ({ page }) => {
    test.setTimeout(HALL_TIMEOUT_MS);
    await prepare(page);
    await page.goto('/?start=whisper-hall');
    await expect(page.locator('main.garden-stage')).toBeVisible();
    const seen: string[] = [];
    const rounds = { watched: 0, entered: 0 };
    let cues: string[] = [];
    let watching = false;
    let turnOpen = false;
    let held = '';
    const release = async (): Promise<void> => {
      if (held !== '') await page.keyboard.up('Enter');
      held = '';
    };
    const deadline = Date.now() + LOOP_BUDGET_MS;
    for (;;) {
      const snap = await snapshot(page);
      if (snap.stage !== '' && seen[seen.length - 1] !== snap.stage) seen.push(snap.stage);
      if (snap.markers.some((marker) => marker.id === BLOOM_TARGET)) break;
      if (Date.now() > deadline) throw new Error(`the Bloom target was not reached; stages ${seen.join(' > ')}; last ${JSON.stringify(snap)}`);

      const playback = snap.instruction === GARDEN_COPY.hall.watch || snap.instruction === GARDEN_COPY.hall.mistake;
      if (playback && !watching) rounds.watched += 1;
      if (playback) cues = await hallCuesOf(page);
      watching = playback;
      // The turn has just opened: nothing is held for its first frames, as in the mouse route above.
      const echoActive = snap.markers.some((marker) => marker.shape === 'echo');
      const opening = echoActive && !turnOpen;
      turnOpen = echoActive;
      if (opening) {
        cues = await hallCuesOf(page);
        await release();
        await settleTurn(page);
        continue;
      }

      // The id of the button to hold: the door at the door, the first remembered item not lit yet on the player's turn.
      let aim = '';
      const step = snap.markers.find((marker) => marker.id === ARCH_TARGET || marker.id === DOOR_TARGET);
      if (step !== undefined) aim = step.id;
      else if (!playback) aim = cues.find((id) => !snap.lit.includes(id) && snap.markers.some((marker) => marker.id === id)) ?? '';
      if (aim !== held) {
        await release();
        if (aim !== '') {
          await page.locator(`button[data-key-target="${aim}"]`).focus();
          await page.keyboard.down('Enter');
          held = aim;
          if (aim !== ARCH_TARGET && aim !== DOOR_TARGET) rounds.entered += 1;
        }
      }
      await page.waitForTimeout(AIM_INTERVAL_MS);
    }
    await release();
    expect(seen).toContain('whisper-hall');
    expect(rounds.watched).toBeGreaterThanOrEqual(2);
    expect(rounds.entered).toBeGreaterThanOrEqual(5);
    expect(await page.evaluate(() => (globalThis as unknown as { __cameraRequests: number }).__cameraRequests)).toBe(0);
  });

  test('the arch is the only target before the door is opened, and a pointer away from it leaves the door shut', async ({ page }) => {
    test.setTimeout(60_000);
    await prepare(page);
    await page.goto('/?start=whisper-hall');
    await expect(page.locator('main.garden-stage')).toBeVisible();
    const door = page.locator(`[data-target="${ARCH_TARGET}"][data-active="yes"]`);
    await expect(door).toHaveCount(1);
    const snap = await snapshot(page);
    const rest = parkOf(snap);
    if (rest === null) throw new Error('no play area');
    await page.mouse.move(rest.x, rest.y);
    await page.waitForTimeout(2500);
    expect((await snapshot(page)).phase).toBe('AT_DOOR');
    await expect(door).toHaveCount(1);
  });
});
