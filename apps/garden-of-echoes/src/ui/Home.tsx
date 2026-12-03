// The Home screen (garden-level design 2.11; requirements 3.1, 3.2, 24.1; bloom-garden Req 8; art-and-theme Req 5.8, 5.9). Real
// DOM buttons and the one-sentence camera explanation before any camera prompt. The screen never requests the camera: its
// buttons are callbacks, and the app decides what they do (Req 3.2, 3.3).
//
// With a saved garden that has plants, Home shows it and offers "Visit my garden" and "Start a new journey" in place of
// "Start" (bloom-garden Req 8.1). "Try without camera" stays and starts a new journey, as before (owner decision of
// 2026-11-30); the camera screen's own "Try without camera" keeps a visit a visit.
//
// The look (art-and-theme Req 5.8): a backdrop of the owner's forest sky, hills and far trees, darkened towards the bottom and
// breathing very slowly in Full motion; floating dust and fireflies on a canvas (homeParticles.ts); the game title; and one
// candle-lit panel with the text and the buttons in their keyboard order. The motion is CSS that prefers-reduced-motion turns
// off.
//
// Home as a landing page (art-and-theme Req 5.9, the owner's design "A" of 2026-12-03): a ticker strip above the title, two
// pills under it, the panel beside a framed still of the Lantern Glade composed from the owner's files, then "How to play"
// with three cards and a footer. The page scrolls; the backdrop covers the hero only.
import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { copy } from '../copy';
import { GARDEN_COPY, LANDING_COPY, SOURCE_URL } from '../copy/garden';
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

/**
 * The layers of the teaser still, farthest first (Req 5.9): the Lantern Glade's sky, far trees, ground and trunks, then two
 * lit lanterns and one unlit. Each key is its CSS modifier, since a file may appear twice.
 */
export const HOME_TEASER: readonly { readonly key: string; readonly art: ArtName }[] = [
  { key: 'sky', art: 'forest-sky' },
  { key: 'trees', art: 'forest-fartrees-a' },
  { key: 'ground', art: 'glade1-ground' },
  { key: 'trunk-left', art: 'glade1-trunk-left' },
  { key: 'trunk-right', art: 'glade1-trunk-right' },
  { key: 'lantern-a', art: 'lantern-lit' },
  { key: 'lantern-b', art: 'lantern-lit' },
  { key: 'lantern-c', art: 'lantern-unlit' },
];

/** The three "How to play" cards, in order (Req 5.9): the owner's target image over each card, its title and its line. */
export const HOME_STEPS: readonly { readonly art: ArtName; readonly title: string; readonly line: string }[] = [
  { art: 'lantern-lit', title: LANDING_COPY.how.raiseTitle, line: LANDING_COPY.how.raise },
  { art: 'spirit-gold', title: LANDING_COPY.how.holdTitle, line: LANDING_COPY.how.hold },
  { art: 'echo-orb', title: LANDING_COPY.how.leanTitle, line: LANDING_COPY.how.lean },
];

/** The lines of the ticker, in order (Req 5.9). */
export const HOME_TICKER: readonly string[] = [
  LANDING_COPY.ticker.camera,
  GARDEN_COPY.title.lantern,
  GARDEN_COPY.title.hall,
  LANDING_COPY.ticker.garden,
  LANDING_COPY.ticker.privacy,
];

/** The style of one image layer: its file once loaded, nothing before (the placeholder colour of its class shows). */
function layerStyle(name: ArtName): CSSProperties {
  const art = artCssOf(name);
  return art === undefined ? {} : { backgroundImage: art.url };
}

/** One copy of the ticker's lines. The second copy is hidden from assistive technology, so the list reads once. */
function TickerList({ hidden }: { readonly hidden: boolean }): ReactElement {
  return (
    <ul className="garden-home__ticker-list" aria-hidden={hidden ? 'true' : undefined}>
      {HOME_TICKER.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

export function Home({ onStart, onTryWithout, garden = null, onVisit }: HomeProps): ReactElement {
  const saved = garden !== null && garden.strokes.length > 0 && onVisit !== undefined;
  // The art loads from main.tsx; Home draws again once it is ready, so the images appear without a reload.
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
      <div className="garden-home__ticker">
        <div className="garden-home__ticker-track">
          <TickerList hidden={false} />
          <TickerList hidden />
        </div>
      </div>
      <div className="garden-home__hero">
        <div className="garden-home__backdrop" aria-hidden="true">
          {HOME_BACKDROP.map((name) => (
            <div key={name} className={`garden-home__layer garden-home__layer--${name}`} data-art={name} style={layerStyle(name)} />
          ))}
        </div>
        <canvas ref={particlesRef} className="garden-home__particles" data-home-particles="" aria-hidden="true" />
        <div className="garden-home__content">
          <h1 className="garden-home__title">{copy.appName}</h1>
          <p className="garden-home__tagline">{LANDING_COPY.tagline}</p>
          <p className="garden-home__journey">{LANDING_COPY.journey}</p>
          <div className="garden-home__stage">
            <section className="garden-panel garden-home__panel">
              <p className="garden-home__eyebrow">{LANDING_COPY.eyebrow}</p>
              <h2 className="garden-home__headline">{LANDING_COPY.headline}</h2>
              <p className="garden-home__pitch">{LANDING_COPY.pitch}</p>
              {saved ? <GardenPreview garden={garden} /> : null}
              <p className="garden-explanation garden-home__why">{GARDEN_COPY.camera.why}</p>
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
            <figure className="garden-home__teaser" role="img" aria-label={LANDING_COPY.teaser}>
              {HOME_TEASER.map(({ key, art }) => (
                <div key={key} className={`garden-home__teaser-layer garden-home__teaser-layer--${key}`} data-art={art} style={layerStyle(art)} />
              ))}
              <span className="garden-home__teaser-tag" aria-hidden="true">
                {GARDEN_COPY.title.lantern}
              </span>
            </figure>
          </div>
        </div>
      </div>
      <section className="garden-home__how" aria-labelledby="garden-home-how">
        <h2 id="garden-home-how" className="garden-home__how-title">
          {LANDING_COPY.how.title}
        </h2>
        <ol className="garden-home__steps">
          {HOME_STEPS.map((step) => (
            <li key={step.art} className="garden-home__step">
              <div className="garden-home__step-art" data-art={step.art} style={layerStyle(step.art)} aria-hidden="true" />
              <h3 className="garden-home__step-title">{step.title}</h3>
              <p className="garden-home__step-line">{step.line}</p>
            </li>
          ))}
        </ol>
        <p className="garden-home__no-camera">{LANDING_COPY.how.noCamera}</p>
      </section>
      <footer className="garden-home__footer">
        <span>{LANDING_COPY.footer.made}</span>
        <a href={SOURCE_URL}>{LANDING_COPY.footer.source}</a>
      </footer>
    </main>
  );
}
