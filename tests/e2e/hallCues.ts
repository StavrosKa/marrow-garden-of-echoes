// The player's eyes, hand and patience in the Echo challenge of Whisper Hall, shared by the browser routes that play the hall
// (hall-level.spec.ts, garden-level.spec.ts). Three things a person does that a route of mouse jumps does not do on its own:
//
// 1. A resting hand is on the play area. In the hall the play area reaches below a 1280 x 720 window (its bottom edge is
//    near y 743), so a corner at the bottom of its box is off screen, and a pointer there is not valid. The dwell latch of
//    the item selected last (marrow Req 17.11, 17.12) clears only in a frame in which that item has a hit area and the
//    pointer is valid and outside it. The hit areas come back only on the player's turn, so when round 2 starts with the
//    item round 1 ended on (one run in three) and the route jumps from an invalid corner straight onto it, the latch never
//    clears and the item never fills: the route stops at "Your turn.". The resting point is therefore taken in the part of
//    the play area that is on screen (`visiblePart`).
// 2. A person's hand is away from the objects when the turn opens. Even with a valid resting pointer, a jump onto that
//    same item before the first frame of the turn has run keeps the latch. The route keeps the pointer at rest for a few
//    animation frames when the turn opens (`settleTurn`), and only then aims.
// 3. A person sees every cue of the playback. A loop that reads the page every pass can miss one under load, when a pass
//    takes longer than the light of an echo stays on. So the page records the cues itself: a MutationObserver keeps, for
//    the playback in progress, the echo markers in the order their data-lit turned "yes".
import type { Page } from '@playwright/test';
import { GARDEN_COPY } from '../../apps/garden-of-echoes/src/copy/garden';

/** Animation frames the pointer stays parked when the player's turn opens: the first frame of the turn and a margin. */
const TURN_SETTLE_FRAMES = 3;

interface CueProbe {
  __hallCues: string[];
}

/** A box in CSS pixels of the window, as getBoundingClientRect gives it. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The part of a box that is inside the window, or null when none of it is. */
export function visiblePart(box: Box, view: { readonly w: number; readonly h: number }): Box | null {
  const left = Math.max(box.x, 0);
  const top = Math.max(box.y, 0);
  const right = Math.min(box.x + box.w, view.w);
  const bottom = Math.min(box.y + box.h, view.h);
  return right > left && bottom > top ? { x: left, y: top, w: right - left, h: bottom - top } : null;
}

/** Before the page loads: the recorder of the playback cues, read later with `hallCuesOf`. */
export async function installHallCueRecorder(page: Page): Promise<void> {
  await page.addInitScript(
    ({ playbackLines }: { playbackLines: readonly string[] }) => {
      const probe = globalThis as unknown as CueProbe;
      probe.__hallCues = [];
      let watching = false;
      const record = (records: readonly MutationRecord[]): void => {
        const line = document.querySelector('.garden-instruction')?.textContent ?? '';
        const playback = playbackLines.includes(line);
        // A new playback (after the lead-in, a mistake or a replay) starts a new list, as the player starts watching again.
        if (playback && !watching) probe.__hallCues = [];
        watching = playback;
        if (!playback) return;
        for (const item of records) {
          const el = item.target as HTMLElement;
          if (item.type !== 'attributes' || el.dataset.shape !== 'echo' || el.dataset.lit !== 'yes') continue;
          const id = el.dataset.target ?? '';
          if (id !== '' && !probe.__hallCues.includes(id)) probe.__hallCues.push(id);
        }
        // A marker that is drawn already lit has no attribute change: it is read from the page as it is now.
        for (const el of document.querySelectorAll<HTMLElement>('[data-shape="echo"][data-lit="yes"]')) {
          const id = el.dataset.target ?? '';
          if (id !== '' && !probe.__hallCues.includes(id)) probe.__hallCues.push(id);
        }
      };
      const start = (): void => {
        new MutationObserver(record).observe(document.documentElement, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['data-lit'],
        });
      };
      if (document.documentElement === null) document.addEventListener('DOMContentLoaded', start, { once: true });
      else start();
    },
    { playbackLines: [GARDEN_COPY.hall.watch, GARDEN_COPY.hall.mistake] },
  );
}

/** The cues of the current or last playback, in the order they lit. */
export async function hallCuesOf(page: Page): Promise<string[]> {
  return page.evaluate(() => [...(globalThis as unknown as CueProbe).__hallCues]);
}

/** Waits for a few animation frames of the page, so the game has run the first frames of a newly opened turn. */
export async function settleTurn(page: Page): Promise<void> {
  await page.evaluate(
    (frames: number) =>
      new Promise<void>((resolve) => {
        let left = frames;
        const tick = (): void => {
          left -= 1;
          if (left <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    TURN_SETTLE_FRAMES,
  );
}
