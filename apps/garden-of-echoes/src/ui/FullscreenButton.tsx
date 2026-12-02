// The full-screen controls: the text button of Home and Pause, and the small icon button in the bottom-right corner of every
// screen. Both call the browser's Fullscreen API on the whole page, so the game keeps running as it was: nothing is reloaded
// or rebuilt, only the window grows. While the page is full screen they read "Exit full screen", because in full screen the
// browser takes the Escape key for itself and the game never sees it. A browser without the API (an iPhone, for one) gets
// neither.
import { useEffect, useState, type ReactElement } from 'react';
import { SCREEN_COPY } from '../copy/garden';
import './theme.css';
import './setup.css';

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

/** Whether the page is full screen now, kept in step with the browser, including its own Escape. */
function useFullscreen(): boolean {
  const [full, setFull] = useState(isFullscreen);
  useEffect(() => {
    const onChange = (): void => setFull(isFullscreen());
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  return full;
}

/** The text button of Home and Pause. */
export function FullscreenButton(): ReactElement | null {
  const full = useFullscreen();
  if (!fullscreenAvailable()) return null;
  return (
    <button type="button" className="garden-button" data-fullscreen="" onClick={toggleFullscreen}>
      {full ? SCREEN_COPY.exitFull : SCREEN_COPY.full}
    </button>
  );
}

/** Four arrows to the corners (enter), or from the corners to the middle (exit). Lines only, in the text colour. */
function FullscreenIcon({ full }: { readonly full: boolean }): ReactElement {
  const d = full
    ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6'
    : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6';
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The small icon button in the bottom-right corner, drawn once over every screen of the game. It has its own theme root,
 * because it sits outside the screens; setup.css takes that root out of the page flow, so it adds no height.
 */
export function FullscreenCorner(): ReactElement | null {
  const full = useFullscreen();
  if (!fullscreenAvailable()) return null;
  const name = full ? SCREEN_COPY.exitFull : SCREEN_COPY.full;
  return (
    <div className="garden-theme garden-corner-root">
      <button type="button" className="garden-corner" data-fullscreen-corner="" aria-label={name} title={name} onClick={toggleFullscreen}>
        <FullscreenIcon full={full} />
      </button>
    </div>
  );
}
