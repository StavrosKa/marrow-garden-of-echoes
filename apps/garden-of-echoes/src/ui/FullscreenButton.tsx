// The full-screen button of Home and Pause. It calls the browser's Fullscreen API on the whole page, so the game keeps
// running as it was: nothing is reloaded or rebuilt, only the window grows. While the page is full screen the same button
// reads "Exit full screen", because in full screen the browser takes the Escape key for itself and the game never sees it.
// A browser without the API (an iPhone, for one) gets no button at all.
import { useEffect, useState, type ReactElement } from 'react';
import { SCREEN_COPY } from '../copy/garden';

/** True when the page is in full screen now. */
function isFullscreen(): boolean {
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

/** True when this browser lets a page go full screen. */
export function fullscreenAvailable(): boolean {
  return document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === 'function';
}

/** Enters full screen, or leaves it when the page is already full screen. A refusal by the browser changes nothing. */
export function toggleFullscreen(): void {
  const request = isFullscreen() ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  void request.catch(() => undefined);
}

export function FullscreenButton(): ReactElement | null {
  const [full, setFull] = useState(isFullscreen);
  useEffect(() => {
    const onChange = (): void => setFull(isFullscreen());
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  if (!fullscreenAvailable()) return null;
  return (
    <button type="button" className="garden-button" data-fullscreen="" onClick={toggleFullscreen}>
      {full ? SCREEN_COPY.exitFull : SCREEN_COPY.full}
    </button>
  );
}
