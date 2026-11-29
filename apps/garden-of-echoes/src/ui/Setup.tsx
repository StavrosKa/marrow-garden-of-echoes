// The camera setup screens (garden-level requirements 3.2, 3.4; design 7.1, gap G8). The permission screen and the hand
// choice are the marrow/react components, with their text from gardenMarrowCopy. The components request nothing: "Use the
// camera" is a callback, and the App starts the camera from it (Req 3.2). The camera preview sits beside the hand choice
// (task 13.1), and it is removed when the screen changes.
import type { ReactElement } from 'react';
import {
  CameraPermissionScreen,
  HandChoiceScreen,
  MarrowCopyProvider,
  SettingsProvider,
  type HandChoice,
  type SettingsStore,
} from 'marrow/react';
import { gardenMarrowCopy } from '../copy/gardenMarrowCopy';
import type { PoseFrame } from 'marrow/core';
import { CameraSkeleton } from './CameraSkeleton';
import { ThemeProvider } from './themeProvider';

export interface SetupProps {
  readonly screen: 'cameraPermission' | 'handChoice';
  /** The settings store the marrow/react controls read (the hand choice stores the hand in it). */
  readonly settings: SettingsStore;
  /** The camera's stream while the camera run has one. Shown beside the hand choice only. */
  readonly previewStream?: MediaStream | null;
  /** The newest camera frame, for the skeleton over the preview (commit C). */
  readonly frameOf?: () => PoseFrame | null;
  readonly onUseCamera: () => void;
  readonly onTryWithout: () => void;
  readonly onHandChosen: (hand: HandChoice) => void;
}

export function Setup({ screen, settings, previewStream = null, frameOf = () => null, onUseCamera, onTryWithout, onHandChosen }: SetupProps): ReactElement {
  return (
    <ThemeProvider>
      <MarrowCopyProvider value={gardenMarrowCopy}>
        <SettingsProvider store={settings}>
          <div className="garden-setup">
            {screen === 'cameraPermission' ? (
              <CameraPermissionScreen failure={null} onStartCamera={onUseCamera} onTryWithout={onTryWithout} />
            ) : (
              <div className="garden-calibration-row">
                <div className="garden-calibration-field">
                  <HandChoiceScreen onContinue={onHandChosen} />
                </div>
                {previewStream !== null ? (
                  <div className="garden-preview">
                    <CameraSkeleton stream={previewStream} frameOf={frameOf} />
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </SettingsProvider>
      </MarrowCopyProvider>
    </ThemeProvider>
  );
}
