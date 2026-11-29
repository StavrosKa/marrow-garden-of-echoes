// The calibration screen of the game (garden-level requirements 3.4, 11.1 to 11.4; task 13.1). It mounts marrow's
// CalibrationScreen with CalibrationExplainer, and the camera preview beside them. It reads the camera play's steps: each
// step gives the calibration state, the mapping and the camera pointers. Calibration completion is reported once, to the App.
// The orbs of marrow's CalibrationScreen are React, so this screen re-renders on every camera frame, as the playground's
// calibration screen does. Stage play uses DOM writes instead (task 13.3).
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { CalibrationScreen, CameraPreview, MarrowCopyProvider, SettingsProvider, type CalibrationPointer, type SettingsStore } from 'marrow/react';
import type { CameraPlay } from '../input/cameraPlay';
import type { InputFrameStep } from '../session/inputFrame';
import { gardenMarrowCopy } from '../copy/gardenMarrowCopy';
import { CalibrationExplainer } from './CalibrationExplainer';
import { ThemeProvider } from './themeProvider';
import './camera.css';

/** The largest width of the camera preview in CSS px (garden-level 13.1; the playground uses the same value). */
export const PREVIEW_MAX_PX = 320;

export interface CalibrationViewProps {
  /** The camera play whose steps are shown. Null before the camera exists: nothing is drawn. */
  readonly play: CameraPlay | null;
  readonly settings: SettingsStore;
  /** Calibration completed. Called once per calibration. */
  readonly onCalibrated: () => void;
  readonly onRetry: () => void;
  readonly onTryWithout: () => void;
}

interface Snapshot {
  readonly step: InputFrameStep | null;
  readonly stream: MediaStream | null;
}

/** The camera pointers of the active wrists, in camera space, for marrow's orbs. */
function pointersOf(step: InputFrameStep): CalibrationPointer[] {
  return step.state.config.activeWrists.map((wrist) => {
    const pointer = step.state.cameraPointers[wrist];
    return pointer !== undefined && pointer.valid
      ? { wrist, valid: true, pos: pointer.pos }
      : { wrist, valid: false, pos: { x: 0, y: 0 } };
  });
}

export function CalibrationView({ play, settings, onCalibrated, onRetry, onTryWithout }: CalibrationViewProps): ReactElement | null {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => ({
    step: play?.last() ?? null,
    stream: play?.previewStream() ?? null,
  }));
  const reported = useRef(false);
  // The listener is set once per play. `onCalibrated` is read through the ref, so a later App render still reaches it.
  const calibrated = useRef(onCalibrated);
  calibrated.current = onCalibrated;

  useEffect(() => {
    if (play === null) return undefined;
    return play.subscribe((next) => {
      setSnapshot({ step: next ?? play.last(), stream: play.previewStream() });
      if (next?.calibrationCompleted === true && !reported.current) {
        reported.current = true;
        calibrated.current();
      }
    });
  }, [play]);

  if (play === null) return null;
  const { step, stream } = snapshot;
  const calibration = step?.state.calibration ?? null;
  const mapping = step?.state.mapping ?? null;
  return (
    <ThemeProvider>
      <MarrowCopyProvider value={gardenMarrowCopy}>
        <SettingsProvider store={settings}>
          <div className="garden-calibration-row">
            <div className="garden-calibration-field">
              {calibration !== null && mapping !== null && step !== null ? (
                <CalibrationScreen
                  calibration={calibration}
                  mapping={mapping}
                  pointers={pointersOf(step)}
                  noUsableSlot={false}
                  onRetry={onRetry}
                  onWholeScreen={() => undefined}
                  onTryWithout={onTryWithout}
                  onSkipHeadView={() => play.skipHeadView()}
                />
              ) : null}
              {calibration !== null ? <CalibrationExplainer paintingMs={calibration.paintingMs} /> : null}
            </div>
            {stream !== null ? (
              <div className="garden-preview">
                <CameraPreview stream={stream} maxWidth={PREVIEW_MAX_PX} />
              </div>
            ) : null}
          </div>
        </SettingsProvider>
      </MarrowCopyProvider>
    </ThemeProvider>
  );
}
