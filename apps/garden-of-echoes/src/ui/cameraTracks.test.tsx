// @vitest-environment jsdom
// Camera tracks stop (garden-level requirement 21.4; task 13.1). The camera is live while its setup runs, and every track
// stops when the camera is left: on switching to simulated input, on Exit, on unmount, and when a request that resolves
// after unmount arrives (the one case where the real Camera Source must stop the stream itself).
//
// The fake source below stops the tracks of its stream on dispose, as marrow's Camera Source does (marrow's own tests
// cover that code). The late-stream test uses the real Camera Source, so its own stop of a late stream is what it checks.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraSourceOptions, PoseSource, StartOutcome } from 'marrow/input';
import { GARDEN_COPY } from '../copy/garden';
import { gardenMarrowCopy } from '../copy/gardenMarrowCopy';
import { App } from './App';

const hoisted = vi.hoisted(() => {
  class FakeTrack {
    readonly kind = 'video';
    live = true;
    stops = 0;
    stop(): void {
      this.stops += 1;
      this.live = false;
    }
  }
  class FakeStream {
    constructor(readonly tracks: FakeTrack[]) {}
    getTracks(): FakeTrack[] {
      return this.tracks;
    }
  }
  /** A fake Camera Source. Its dispose stops the tracks of the stream it was given. */
  class FakeSource {
    disposed = 0;
    stream: FakeStream | null = null;
    finish: ((outcome: StartOutcome) => void) | null = null;
    constructor(readonly options: CameraSourceOptions) {}
    start(): Promise<StartOutcome> {
      const request = this.options.getUserMedia?.({ video: true, audio: false });
      request?.then(
        (stream) => {
          this.stream = stream as unknown as FakeStream;
        },
        () => undefined,
      );
      return new Promise((resolve) => {
        this.finish = resolve;
      });
    }
    latest(): null {
      return null;
    }
    dispose(): void {
      this.disposed += 1;
      for (const track of this.stream?.getTracks() ?? []) track.stop();
    }
  }
  return { FakeTrack, FakeStream, FakeSource, sources: [] as FakeSource[], real: false };
});

vi.mock('marrow/input', async (importOriginal) => {
  const actual = await importOriginal<typeof import('marrow/input')>();
  return {
    ...actual,
    createCameraSource: (options: CameraSourceOptions): PoseSource => {
      if (hoisted.real) return actual.createCameraSource(options);
      const source = new hoisted.FakeSource(options);
      hoisted.sources.push(source);
      return source;
    },
    createPointerSource: () => ({ start: async () => undefined, latest: () => null, dispose: () => undefined }),
  };
});
vi.mock('world-view/pixi', () => ({
  createSceneManager: () => ({ start: async () => undefined, dispose: () => undefined, setTargets: () => undefined, setTargetColour: () => undefined }),
}));
vi.mock('./frames', () => ({ browserFrames: { request: () => 0, cancel: () => undefined } }));
vi.mock('../audio/gardenAudio', () => ({
  createGardenAudio: () => ({ setMuted: () => undefined, setVolume: () => undefined, start: () => undefined, playNote: () => undefined, dispose: () => undefined }),
}));
vi.mock('../audio/tonePlayer', () => ({ createTonePlayer: () => ({}) }));

const ORIGINAL = Object.getOwnPropertyDescriptor(globalThis.navigator, 'mediaDevices');
let tracks: InstanceType<typeof hoisted.FakeTrack>[] = [];
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  hoisted.sources.length = 0;
  hoisted.real = false;
  tracks = [new hoisted.FakeTrack(), new hoisted.FakeTrack()];
  const stream = new hoisted.FakeStream(tracks);
  getUserMedia = vi.fn(() => Promise.resolve(stream));
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
});

afterEach(() => {
  if (ORIGINAL !== undefined) Object.defineProperty(globalThis.navigator, 'mediaDevices', ORIGINAL);
  else Reflect.deleteProperty(globalThis.navigator, 'mediaDevices');
});

/** The source the App made last, which is the camera of the current run. */
function lastSource(): InstanceType<typeof hoisted.FakeSource> {
  const source = hoisted.sources.at(-1);
  if (source === undefined) throw new Error('no camera source was made');
  return source;
}

/** Home, Start, "Use the camera", and the camera ready. The hand choice is then on screen. */
async function startAndBeReady(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: GARDEN_COPY.home.start }));
  await user.click(await screen.findByRole('button', { name: gardenMarrowCopy.camera.useCamera }));
  await act(async () => {
    lastSource().finish?.('ready');
    await new Promise((done) => setTimeout(done, 0));
  });
  await screen.findByRole('radio', { name: gardenMarrowCopy.hands.right });
}

/** Every track was stopped, and none is live. The failure names the track's index. */
function expectEveryTrackStopped(): void {
  tracks.forEach((track, index) => {
    expect(track.stops, `track ${index} stop calls`).toBeGreaterThanOrEqual(1);
    expect(track.live, `track ${index} is live`).toBe(false);
  });
}

describe('camera tracks at exit and unmount (requirement 21.4)', () => {
  it('while the camera is set up, its tracks are live', async () => {
    const user = userEvent.setup();
    render(<App />);
    await startAndBeReady(user);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(tracks.every((track) => track.live)).toBe(true);
  });

  it('switching to simulated input stops every track, and Exit from the stage leaves them stopped', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: GARDEN_COPY.home.start }));
    await user.click(await screen.findByRole('button', { name: gardenMarrowCopy.camera.useCamera }));
    // The stream arrives while the permission screen is still up, so its tracks are live when the switch is made.
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    expect(tracks.every((track) => track.live)).toBe(true);
    await user.click(screen.getByRole('button', { name: gardenMarrowCopy.camera.tryWithout }));
    await screen.findByText(GARDEN_COPY.label.simulated);
    expectEveryTrackStopped();

    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: GARDEN_COPY.pause.exit }));
    await screen.findByRole('button', { name: GARDEN_COPY.home.start });
    expectEveryTrackStopped();
  });

  it('unmounting the app stops every track', async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await startAndBeReady(user);
    view.unmount();
    expectEveryTrackStopped();
  });

  it('a camera request that resolves after unmount still stops every track (the real Camera Source)', async () => {
    hoisted.real = true;
    let release: ((stream: MediaStream) => void) | null = null;
    getUserMedia.mockImplementation(
      () =>
        new Promise<MediaStream>((resolve) => {
          release = resolve;
        }),
    );
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(screen.getByRole('button', { name: GARDEN_COPY.home.start }));
    await user.click(await screen.findByRole('button', { name: gardenMarrowCopy.camera.useCamera }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    view.unmount();

    // The browser answers after the screen has gone. No track may be left running.
    await act(async () => {
      if (release === null) throw new Error('the request was not made');
      release(new hoisted.FakeStream(tracks) as unknown as MediaStream);
      await new Promise((done) => setTimeout(done, 0));
    });
    expectEveryTrackStopped();
  });
});
