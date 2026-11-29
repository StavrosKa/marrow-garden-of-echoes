// The setup flow of the app (garden-level requirements 3.1 to 3.4, 10.6, 11; design 10). A pure step function: each event
// gives the new state and the effects to run. The App runs an effect from the click or the frame that caused the event, so
// the camera is requested only from the click of "Use the camera" (Req 3.2). Pure code: no React, no DOM.
//
// A camera that is denied or missing enters simulated input at once (Req 3.3). Simulated input shows its label on the stage.
// The stage keeps its own mode: `camera` or `simulated`.

import type { HandChoice } from 'marrow/react';

/** The camera failures the setup can report (the marrow/react type of a failed camera start). */
export type CameraFailure = 'denied' | 'no-camera' | 'model-failed';

/** The outcome of a camera request: ready, or a failure. */
export type CameraOutcome = 'ready' | CameraFailure;

export type SetupScreen = 'home' | 'cameraPermission' | 'handChoice' | 'calibrating' | 'stage' | 'noUsableSlot';

/** Camera mode, or simulated input. Simulated input never requests the camera. */
export type SetupMode = 'camera' | 'simulated';

export interface SetupState {
  readonly screen: SetupScreen;
  readonly mode: SetupMode;
  /** The last camera failure, kept for the record. It never changes the screen by itself. */
  readonly failure: CameraFailure | null;
  /** A Recover is in progress: its outcome keeps the stage when it is ready (Req 23.8, the tracking overlay). */
  readonly recovering: boolean;
}

export const INITIAL_SETUP: SetupState = { screen: 'home', mode: 'camera', failure: null, recovering: false };

export type SetupEvent =
  /** "Start" on Home (Req 3.1). */
  | { readonly kind: 'start' }
  /** "Use the camera" on the permission screen. The camera is started from this click (Req 3.2). */
  | { readonly kind: 'useCamera' }
  /** "Try without camera", on any screen after Home (Req 3.3). */
  | { readonly kind: 'tryWithout' }
  /** The result of a camera start, or of a Recover. */
  | { readonly kind: 'cameraOutcome'; readonly outcome: CameraOutcome }
  /** Continue on the hand choice. The hand decides the wrists the calibration uses. */
  | { readonly kind: 'handChosen'; readonly hand: HandChoice }
  /** Calibration completed, and no stage is placed from it yet (13.1 hands over to simulated input, see the App). */
  | { readonly kind: 'calibrated' }
  /** A stage placed no target: no usable slot (Req 10.6). */
  | { readonly kind: 'noSlot' }
  /** "Retry calibration" (Req 10.6, task 10.4): camera mode paints again, and simulated input starts the stage again. */
  | { readonly kind: 'retryCalibration' }
  /** Recalibrate in Pause, camera mode: calibration runs again, and the stage starts again from its beginning (13.3). */
  | { readonly kind: 'recalibrate' }
  /** Recover on the tracking overlay: the camera starts again from its click (Req 23.8). */
  | { readonly kind: 'recover' }
  /** Exit to Home (Req 24.5). */
  | { readonly kind: 'exit' };

export type SetupEffect =
  | { readonly kind: 'startCamera' }
  | { readonly kind: 'stopCamera' }
  | { readonly kind: 'beginCalibration'; readonly hand: HandChoice }
  | { readonly kind: 'retryCalibration' }
  | { readonly kind: 'recoverCamera' };

export interface SetupStep {
  readonly state: SetupState;
  readonly effects: readonly SetupEffect[];
}

const NO_EFFECTS: readonly SetupEffect[] = [];

function unchanged(state: SetupState): SetupStep {
  return { state, effects: NO_EFFECTS };
}

/** The screens from which "Try without camera" is offered (Req 3.3). */
const TRY_WITHOUT_FROM: readonly SetupScreen[] = ['home', 'cameraPermission', 'handChoice', 'calibrating', 'stage', 'noUsableSlot'];

/** The next state of the setup flow for one event. An event that does not apply to the current screen changes nothing. */
export function stepSetup(state: SetupState, event: SetupEvent): SetupStep {
  switch (event.kind) {
    case 'start':
      if (state.screen !== 'home') return unchanged(state);
      return unchanged({ ...INITIAL_SETUP, screen: 'cameraPermission' });

    case 'useCamera':
      if (state.screen !== 'cameraPermission') return unchanged(state);
      return { state: { ...state, failure: null }, effects: [{ kind: 'startCamera' }] };

    case 'tryWithout':
      if (!TRY_WITHOUT_FROM.includes(state.screen) || (state.screen === 'stage' && state.mode === 'simulated')) {
        return unchanged(state);
      }
      return {
        state: { ...state, screen: 'stage', mode: 'simulated', recovering: false },
        effects: [{ kind: 'stopCamera' }],
      };

    case 'cameraOutcome':
      if (state.recovering) {
        if (event.outcome === 'ready') return unchanged({ ...state, recovering: false });
        return {
          state: { ...state, screen: 'stage', mode: 'simulated', recovering: false, failure: event.outcome },
          effects: [{ kind: 'stopCamera' }],
        };
      }
      if (state.screen !== 'cameraPermission') return unchanged(state);
      if (event.outcome === 'ready') return unchanged({ ...state, screen: 'handChoice' });
      // A denied or missing camera enters simulated input at once (Req 3.3).
      return unchanged({ ...state, screen: 'stage', mode: 'simulated', failure: event.outcome });

    case 'handChosen':
      if (state.screen !== 'handChoice') return unchanged(state);
      return { state: { ...state, screen: 'calibrating' }, effects: [{ kind: 'beginCalibration', hand: event.hand }] };

    case 'calibrated':
      // Placement with the calibrated grids comes in 13.2, and play with the camera in 13.3. Until then, calibration hands
      // over to the stage in simulated input, and the camera is stopped (Req 21.4).
      if (state.screen !== 'calibrating') return unchanged(state);
      return { state: { ...state, screen: 'stage', mode: 'simulated' }, effects: [{ kind: 'stopCamera' }] };

    case 'noSlot':
      return state.screen === 'stage' ? unchanged({ ...state, screen: 'noUsableSlot' }) : unchanged(state);

    case 'retryCalibration':
      if (state.screen === 'noUsableSlot' && state.mode === 'simulated') return unchanged({ ...state, screen: 'stage' });
      if (state.mode !== 'camera') return unchanged(state);
      if (state.screen !== 'calibrating' && state.screen !== 'noUsableSlot') return unchanged(state);
      return { state: { ...state, screen: 'calibrating' }, effects: [{ kind: 'retryCalibration' }] };

    case 'recalibrate':
      // Camera mode only. The stage unmounts while calibrating, so it starts again from its beginning on return (13.3).
      if (state.screen !== 'stage' || state.mode !== 'camera') return unchanged(state);
      return { state: { ...state, screen: 'calibrating' }, effects: [{ kind: 'retryCalibration' }] };

    case 'recover':
      if (state.screen !== 'stage' || state.mode !== 'camera') return unchanged(state);
      return { state: { ...state, recovering: true }, effects: [{ kind: 'recoverCamera' }] };

    case 'exit':
      return { state: INITIAL_SETUP, effects: [{ kind: 'stopCamera' }] };
  }
}
