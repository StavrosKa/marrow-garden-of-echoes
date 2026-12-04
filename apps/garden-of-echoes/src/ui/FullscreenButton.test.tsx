// @vitest-environment jsdom
// The full-screen buttons, text and corner icon: each asks the browser for full screen, reads "Exit full screen" while the
// page is full screen and leaves it from there, and is absent on a browser without the Fullscreen API. jsdom has no such API, so each test puts a
// stand-in on the document.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCREEN_COPY } from '../copy/garden';
import { CornerButtons, FullscreenButton } from './FullscreenButton';

/** Puts a working Fullscreen API on the document, and returns its two calls. */
function stubFullscreen(): { request: ReturnType<typeof vi.fn>; exit: ReturnType<typeof vi.fn> } {
  let element: Element | null = null;
  const change = (next: Element | null): Promise<void> => {
    element = next;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  const request = vi.fn(() => change(document.documentElement));
  const exit = vi.fn(() => change(null));
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element });
  Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: request });
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
  return { request, exit };
}

afterEach(() => {
  cleanup();
  for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) Reflect.deleteProperty(document, key);
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
});

describe('FullscreenButton', () => {
  it('is absent when the browser has no Fullscreen API', () => {
    render(<FullscreenButton />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks for full screen, then reads "Exit full screen" and leaves it', async () => {
    const { request, exit } = stubFullscreen();
    const user = userEvent.setup();
    render(<FullscreenButton />);
    await user.click(screen.getByRole('button', { name: SCREEN_COPY.full }));
    expect(request).toHaveBeenCalledTimes(1);
    const leave = await screen.findByRole('button', { name: SCREEN_COPY.exitFull });
    expect(leave.classList.contains('garden-button')).toBe(true);
    await user.click(leave);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: SCREEN_COPY.full })).toBeTruthy();
  });

  it('follows a change made outside it, such as the browser\'s own Escape', () => {
    stubFullscreen();
    render(<FullscreenButton />);
    act(() => {
      void document.documentElement.requestFullscreen();
    });
    expect(screen.getByRole('button', { name: SCREEN_COPY.exitFull })).toBeTruthy();
    act(() => {
      void document.exitFullscreen();
    });
    expect(screen.getByRole('button', { name: SCREEN_COPY.full })).toBeTruthy();
  });

  it('the corner icon is absent without the API, and with it toggles full screen under the same names', async () => {
    const absent = render(<CornerButtons />);
    expect(screen.queryByRole('button', { name: SCREEN_COPY.full })).toBeNull();
    absent.unmount();
    const { request, exit } = stubFullscreen();
    const user = userEvent.setup();
    render(<CornerButtons />);
    const enter = screen.getByRole('button', { name: SCREEN_COPY.full });
    expect(enter.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    await user.click(enter);
    expect(request).toHaveBeenCalledTimes(1);
    await user.click(await screen.findByRole('button', { name: SCREEN_COPY.exitFull }));
    expect(exit).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: SCREEN_COPY.full })).toBeTruthy();
  });

  it('the corner music button is there without the Fullscreen API, starts off, and the player turns it on and off', async () => {
    const user = userEvent.setup();
    render(<CornerButtons />);
    const music = screen.getByRole('button', { name: SCREEN_COPY.music });
    expect(music.getAttribute('aria-pressed')).toBe('false');
    // jsdom has no AudioContext, so the load fails and the button turns back off: no sound is never shown as on.
    await user.click(music);
    expect(await screen.findByRole('button', { name: SCREEN_COPY.music, pressed: false })).toBeTruthy();
  });
});
