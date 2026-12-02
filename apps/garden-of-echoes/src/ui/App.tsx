// The app without a ?start value (garden-level requirements 3, 10, 11, 20; design 10). It shows Home, the camera setup, the
// calibration, and the stage. The camera is requested only by the "Use the camera" click, through the effect that click
// causes. A ?start value never reaches this file: main.tsx routes it to GardenStage (Req 20.2).
//
// The App owns the camera play. It is disposed on Exit, on switching to simulated input, on unmount and on pagehide, so no
// camera track outlives its screen (Req 21.4).
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { TUNING } from 'marrow/core';
import { createCameraSource as marrowCreateCameraSource } from 'marrow/input';
import { createSettingsStore, type HandChoice } from 'marrow/react';
import { createCameraPlay, type CameraPlay } from '../input/cameraPlay';
import type { CreateCameraSource } from '../input/cameraRun';
import { calibrationDemandOf } from '../session/calibrationDemand';
import { INITIAL_SETUP, stepSetup, type SetupEffect, type SetupEvent, type SetupState } from '../session/setupState';
import type { StageId } from '../session/stageOrder';
import { interactionPoint } from '../session/stageDriver';
import { LANTERN_COUNT, loadLanternGlade } from '../stages/lantern-glade/content';
import lanternJson from '../stages/lantern-glade/content.json';
import { CalibrationView } from './CalibrationView';
import { browserFrames } from './frames';
import { GardenStage, SETTINGS_PREFIX, type CalibratedReach } from './GardenStage';
import { Home } from './Home';
import { NoUsableSlot } from './NoUsableSlot';
import { Setup } from './Setup';
import { ThemeProvider } from './themeProvider';
import { browserGardenStore, loadGarden, type GardenStore } from '../stages/bloom/gardenStore';

/** The stage that the App starts in: the first stage of the route. */
const FIRST_STAGE: StageId = 'lantern-glade';
/** The play area's aspect, as GardenStage uses it. */
const ASPECT = 16 / 9;
const REDUCED_QUERY = '(prefers-reduced-motion:reduce)';

/** The camera devices the App uses. Left out, the browser's and marrow's own. The tests pass fakes. */
export interface AppCamera {
  readonly createCameraSource: CreateCameraSource;
  readonly getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
}

export interface AppProps {
  readonly camera?: AppCamera;
  /** Where the garden is kept (bloom-garden design section 5.2). Left out, the browser's localStorage. */
  readonly gardenStore?: GardenStore;
}

/** A new journey plays both levels; a visit goes to the saved garden after setup and calibration (bloom-garden Req 8.2, 8.3). */
type Journey = 'new' | 'visit';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_QUERY).matches;
}

export function App({ camera, gardenStore }: AppProps = {}): ReactElement {
  const [state, setState] = useState<SetupState>(INITIAL_SETUP);
  const latest = useRef<SetupState>(INITIAL_SETUP);
  const playRef = useRef<CameraPlay | null>(null);
  const [settings] = useState(() => createSettingsStore({ prefix: SETTINGS_PREFIX, prefersReducedMotion: prefersReducedMotion() }));
  const [store] = useState<GardenStore>(() => gardenStore ?? browserGardenStore());
  const [journey, setJourney] = useState<Journey>('new');

  /** The camera play of this page, made on the first camera request. Its demand is the lantern round's (garden-level 13.1). */
  function playOf(): CameraPlay {
    if (playRef.current === null) {
      const devices: AppCamera = camera ?? {
        createCameraSource: marrowCreateCameraSource,
        getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
      };
      const lantern = loadLanternGlade(lanternJson);
      const demand = calibrationDemandOf(lantern.slots.map(interactionPoint), LANTERN_COUNT, { aspect: ASPECT, sceneScale: 1 }, TUNING.hitRadius);
      playRef.current = createCameraPlay({
        basePath: import.meta.env.BASE_URL,
        createCameraSource: devices.createCameraSource,
        getUserMedia: devices.getUserMedia,
        requestFrame: browserFrames.request,
        cancelFrame: browserFrames.cancel,
        playAspect: ASPECT,
        demand,
        tuning: TUNING,
      });
    }
    return playRef.current;
  }

  /** Disposes the camera play and every track it holds. Safe to call with no play. */
  function stopPlay(): void {
    playRef.current?.dispose();
    playRef.current = null;
  }

  /** Applies one event: the state moves on, and each effect runs. The latest state is kept in a ref, for the async results. */
  function send(event: SetupEvent): void {
    const step = stepSetup(latest.current, event);
    latest.current = step.state;
    setState(step.state);
    for (const effect of step.effects) run(effect);
  }

  function run(effect: SetupEffect): void {
    switch (effect.kind) {
      case 'startCamera':
        // Called from the click of "Use the camera": the Camera Source asks for the camera first thing (Req 3.2).
        playOf().start((outcome) => send({ kind: 'cameraOutcome', outcome }));
        return;
      case 'stopCamera':
        stopPlay();
        return;
      case 'beginCalibration':
        playOf().beginCalibration(effect.hand);
        return;
      case 'retryCalibration':
        playRef.current?.retryCalibration();
        return;
      case 'recoverCamera':
        playOf().recover((outcome) => send({ kind: 'cameraOutcome', outcome }));
        return;
    }
  }

  // The camera is released when the page is left and when the App goes away (Req 21.4).
  useEffect(() => {
    window.addEventListener('pagehide', stopPlay);
    return () => {
      window.removeEventListener('pagehide', stopPlay);
      stopPlay();
    };
  }, []);

  /** Exit from the stage's Pause screen goes to Home (Req 24.5). */
  function leave(): void {
    send({ kind: 'exit' });
  }

  if (state.screen === 'home') {
    // The garden is read each time Home shows, so a garden saved in this visit is on Home after Exit (bloom-garden Req 8.1).
    const garden = loadGarden(store);
    return (
      <ThemeProvider>
        <Home
          garden={garden}
          onVisit={() => {
            setJourney('visit');
            send({ kind: 'start' });
          }}
          onStart={() => {
            setJourney('new');
            send({ kind: 'start' });
          }}
          onTryWithout={() => {
            setJourney('new');
            send({ kind: 'tryWithout' });
          }}
        />
      </ThemeProvider>
    );
  }
  if (state.screen === 'cameraPermission' || state.screen === 'handChoice') {
    return (
      <Setup
        screen={state.screen}
        settings={settings}
        previewStream={playRef.current?.previewStream() ?? null}
        frameOf={() => playRef.current?.frame() ?? null}
        onUseCamera={() => send({ kind: 'useCamera' })}
        onTryWithout={() => send({ kind: 'tryWithout' })}
        onHandChosen={(hand: HandChoice) => send({ kind: 'handChosen', hand })}
      />
    );
  }
  if (state.screen === 'calibrating') {
    return (
      <CalibrationView
        play={playRef.current}
        settings={settings}
        onCalibrated={() => send({ kind: 'calibrated' })}
        onRetry={() => send({ kind: 'retryCalibration' })}
        onTryWithout={() => send({ kind: 'tryWithout' })}
      />
    );
  }
  if (state.screen === 'noUsableSlot') {
    return (
      <ThemeProvider>
        <NoUsableSlot onRetry={() => send({ kind: 'retryCalibration' })} onTryWithout={() => send({ kind: 'tryWithout' })} />
      </ThemeProvider>
    );
  }
  // The stage takes the theme too, so its Pause panel, buttons and tracking-lost overlay read the app's --marrow-* values
  // and not marrow's neutral defaults (art-and-theme Req 5.3).
  return (
    <ThemeProvider>
    <GardenStage
      stage={journey === 'visit' ? 'bloom' : FIRST_STAGE}
      gardenStore={store}
      onNoSlot={() => send({ kind: 'noSlot' })}
      settings={settings}
      onExit={leave}
      calibrated={state.mode === 'camera' ? calibratedOf(playRef.current) : null}
      camera={state.mode === 'camera' ? playRef.current : null}
      onRecover={() => send({ kind: 'recover' })}
      onTryWithout={() => send({ kind: 'tryWithout' })}
      onRecalibrate={() => send({ kind: 'recalibrate' })}
    />
    </ThemeProvider>
  );
}

/** The reach of the finished calibration, or null before it completes (task 13.2). */
function calibratedOf(play: CameraPlay | null): CalibratedReach | null {
  const state = play?.state() ?? null;
  const result = state?.calibration.result ?? null;
  if (state === null || result === null) return null;
  return { grids: result.grids, activeWrists: state.config.activeWrists, mapping: state.mapping };
}
