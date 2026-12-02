// The Home screen (garden-level design 2.11; requirements 3.1, 3.2, 24.1; bloom-garden Req 8; art-and-theme Req 5.8). Real DOM
// buttons and the one-sentence camera explanation before any camera prompt. The screen never requests the camera: its buttons
// are callbacks, and the app decides what they do (Req 3.2, 3.3).
//
// With a saved garden that has plants, Home shows it and offers "Visit my garden" and "Start a new journey" in place of
// "Start" (bloom-garden Req 8.1). "Try without camera" stays and starts a new journey, as before (owner decision of
// 2026-11-30); the camera screen's own "Try without camera" keeps a visit a visit.
//
// The look (art-and-theme Req 5.8): a full-screen backdrop of the owner's forest sky, hills and far trees, darkened towards the
// bottom and breathing very slowly in Full motion; floating dust and fireflies on a canvas (homeParticles.ts); the game title; and
// one candle-lit panel with the text and the buttons in their keyboard order. The motion is CSS that prefers-reduced-motion
// turns off.
import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { copy } from '../copy';
import { GARDEN_COPY } from '../copy/garden';
import { artCssOf, artReady } from '../scene/artStore';
import type { ArtName } from '../scene/artRegistry';
import type { Garden } from '../stages/bloom/garden';
import { FullscreenButton } from './FullscreenButton';
import { GardenPreview } from './GardenPreview';
import { useHomeParticles } from './homeParticles';
import './setup.css';

export interface HomeProps {
  readonly onStart: () => void;
  readonly onTryWithout: () => void;
  /** The saved garden, or null when there is none (bloom-garden Req 8.4). */
  readonly garden?: Garden | null;
  /** "Visit my garden": setup and calibration, then Bloom (bloom-garden Req 8.2). */
  readonly onVisit?: () => void;
}

/** The backdrop's layers, farthest first. A missing file leaves its layer's placeholder colour (setup.css). */
export const HOME_BACKDROP: readonly ArtName[] = ['forest-sky', 'forest-hills', 'forest-fartrees-a'];

/** The style of one backdrop layer: its file once loaded, nothing before (the placeholder colour of its class shows). */
function layerStyle(name: ArtName): CSSProperties {
  const art = artCssOf(name);
  return art === undefined ? {} : { backgroundImage: art.url };
}

export function Home({ onStart, onTryWithout, garden = null, onVisit }: HomeProps): ReactElement {
  const saved = garden !== null && garden.strokes.length > 0 && onVisit !== undefined;
  // The art loads from main.tsx; Home draws again once it is ready, so the backdrop appears without a reload.
  const [, setArtLoaded] = useState(false);
  // The floating dust and fireflies (art-and-theme Req 6.6); none under reduced motion.
  const particlesRef = useRef<HTMLCanvasElement>(null);
  useHomeParticles(particlesRef);
  useEffect(() => {
    let live = true;
    void artReady().then(() => {
      if (live) setArtLoaded(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return (
    <main className="garden-home">
      <div className="garden-home__backdrop" aria-hidden="true">
        {HOME_BACKDROP.map((name) => (
          <div key={name} className={`garden-home__layer garden-home__layer--${name}`} data-art={name} style={layerStyle(name)} />
        ))}
      </div>
      <canvas ref={particlesRef} className="garden-home__particles" data-home-particles="" aria-hidden="true" />
      <div className="garden-home__content">
        <h1 className="garden-home__title">{copy.appName}</h1>
        <section className="garden-panel garden-home__panel">
          {saved ? <GardenPreview garden={garden} /> : null}
          <p className="garden-explanation">{GARDEN_COPY.camera.why}</p>
          <div className="garden-actions">
            {saved ? (
              <>
                <button type="button" className="garden-button garden-button--primary" onClick={onVisit}>
                  {GARDEN_COPY.home.visit}
                </button>
                <button type="button" className="garden-button" onClick={onStart}>
                  {GARDEN_COPY.home.newJourney}
                </button>
              </>
            ) : (
              <button type="button" className="garden-button garden-button--primary" onClick={onStart}>
                {GARDEN_COPY.home.start}
              </button>
            )}
            <button type="button" className="garden-button" onClick={onTryWithout}>
              {GARDEN_COPY.home.noCamera}
            </button>
            <FullscreenButton />
          </div>
          <p className="garden-how">{GARDEN_COPY.home.how}</p>
        </section>
      </div>
    </main>
  );
}
