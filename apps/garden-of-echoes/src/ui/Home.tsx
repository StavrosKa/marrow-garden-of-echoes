// The Home screen (garden-level design 2.11; requirements 3.1, 3.2, 24.1; bloom-garden Req 8). Real DOM buttons and the
// one-sentence camera explanation before any camera prompt. The screen never requests the camera: its buttons are callbacks,
// and the app decides what they do (Req 3.2, 3.3).
//
// With a saved garden that has plants, Home shows it and offers "Visit my garden" and "Start a new journey" in place of
// "Start" (bloom-garden Req 8.1). "Try without camera" stays and starts a new journey, as before (owner decision of
// 2026-11-30); the camera screen's own "Try without camera" keeps a visit a visit.
import type { ReactElement } from 'react';
import { copy } from '../copy';
import { GARDEN_COPY } from '../copy/garden';
import type { Garden } from '../stages/bloom/garden';
import { GardenPreview } from './GardenPreview';
import './setup.css';

export interface HomeProps {
  readonly onStart: () => void;
  readonly onTryWithout: () => void;
  /** The saved garden, or null when there is none (bloom-garden Req 8.4). */
  readonly garden?: Garden | null;
  /** "Visit my garden": setup and calibration, then Bloom (bloom-garden Req 8.2). */
  readonly onVisit?: () => void;
}

export function Home({ onStart, onTryWithout, garden = null, onVisit }: HomeProps): ReactElement {
  const saved = garden !== null && garden.strokes.length > 0 && onVisit !== undefined;
  return (
    <main className="garden-home">
      <h1>{copy.appName}</h1>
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
      </div>
      <p className="garden-how">{GARDEN_COPY.home.how}</p>
    </main>
  );
}
