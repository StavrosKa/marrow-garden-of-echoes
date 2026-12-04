// The full-screen controls: the text button of Home and Pause, and the small icon buttons (music and full screen) in the
// bottom-right corner of every screen. Both call the browser's Fullscreen API on the whole page, so the game keeps running as it was: nothing is reloaded
// or rebuilt, only the window grows. While the page is full screen they read "Exit full screen", because in full screen the
// browser takes the Escape key for itself and the game never sees it. A browser without the API (an iPhone, for one) gets
// neither full-screen button (the corner keeps its music button).
import { useEffect, useState, type ReactElement } from 'react';
import { createMusicLoop } from '../audio/musicLoop';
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

/** A note (music), struck through while the music is off. Lines only, in the text colour. */
function MusicIcon({ on }: { readonly on: boolean }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {on ? null : <path d="M3 3l18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

/** One loop for the whole page, so it plays on across every screen. Nothing loads before the first turn-on. */
const music = createMusicLoop(`${import.meta.env.BASE_URL}audio/garden-loop.mp3`, () => new AudioContext());

/** The music toggle. Off on every page load; only the player's click turns it on. */
function MusicButton(): ReactElement {
  const [on, setOn] = useState(false);
  const toggle = (): void => {
    const next = !on;
    setOn(next);
    // A failed load turns the button back off.
    music.setOn(next).catch(() => setOn(false));
  };
  return (
    <button type="button" className="garden-corner" data-music-corner="" aria-label={SCREEN_COPY.music} aria-pressed={on} title={SCREEN_COPY.music} onClick={toggle}>
      <MusicIcon on={on} />
    </button>
  );
}

/**
 * The small icon buttons in the bottom-right corner, drawn once over every screen of the game: music, then full screen. They
 * have their own theme root, because they sit outside the screens; setup.css takes that root out of the page flow, so it
 * adds no height. A browser without the Fullscreen API gets the music button alone.
 */
export function CornerButtons(): ReactElement {
  const full = useFullscreen();
  const name = full ? SCREEN_COPY.exitFull : SCREEN_COPY.full;
  return (
    <div className="garden-theme garden-corner-root">
      <MusicButton />
      {fullscreenAvailable() ? (
        <button type="button" className="garden-corner" data-fullscreen-corner="" aria-label={name} title={name} onClick={toggleFullscreen}>
          <FullscreenIcon full={full} />
        </button>
      ) : null}
    </div>
  );
}
