// The camera run of the app (garden-level design 10; requirements 3.2, 3.3, 21.4). It makes the hidden video element,
// creates the Camera Source with every URL under the base path, and wraps getUserMedia so that the preview can show the
// stream. The Camera Source owns the tracks and stops them on dispose. This file never stops a track itself, and it
// keeps no frame. The playground and the game both use it, so the camera is requested the same way in both.
//
// Only a click may call `start`: the Camera Source asks for the camera as the first thing it does (marrow Req 5.1), so the
// caller must be inside the user's click handler. Each start replaces the previous run, and an outcome from a replaced run is
// dropped.
import type { PoseFrame } from 'marrow/core';
import type { CameraSourceOptions, PoseSource, StartOutcome } from 'marrow/input';

/** The Camera Source's constructor. It matches `createCameraSource` of marrow/input. */
export type CreateCameraSource = (options: CameraSourceOptions) => PoseSource;

export interface CameraRunDeps {
  /** The app's base path, from `import.meta.env.BASE_URL`. Every URL of the camera's files is built from it (Req 21.2). */
  readonly basePath: string;
  readonly createCameraSource: CreateCameraSource;
  /** The browser's getUserMedia, or a fake in tests. */
  readonly getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  /** Called when the preview stream of the current run changes. */
  readonly onPreview?: () => void;
}

export interface CameraRun {
  /** Starts the camera from a click. `onOutcome` receives the one outcome of this run, unless a newer run replaced it. */
  start(onOutcome: (outcome: StartOutcome) => void): void;
  /** The newest frame of the current run, or null. */
  latest(): PoseFrame | null;
  /** The camera's stream while the current run has one, for the preview. */
  previewStream(): MediaStream | null;
  /** Disposes the current run. Its tracks stop. Safe to call again. */
  dispose(): void;
}

export function createCameraRun(deps: CameraRunDeps): CameraRun {
  let camera: PoseSource | null = null;
  let preview: MediaStream | null = null;

  function dispose(): void {
    camera?.dispose();
    camera = null;
    preview = null;
  }

  return {
    start(onOutcome) {
      dispose();
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      const source: PoseSource = deps.createCameraSource({
        basePath: deps.basePath,
        video,
        getUserMedia: (constraints) => {
          const request = deps.getUserMedia(constraints);
          // The preview takes the stream only while this run is the current one, so a stream from a replaced run never shows.
          request.then(
            (stream) => {
              if (camera === source) {
                preview = stream;
                deps.onPreview?.();
              }
            },
            () => undefined,
          );
          return request;
        },
      });
      camera = source;
      void source.start().then((outcome) => {
        if (camera === source) onOutcome(outcome);
      });
    },
    latest: () => camera?.latest() ?? null,
    previewStream: () => preview,
    dispose,
  };
}
