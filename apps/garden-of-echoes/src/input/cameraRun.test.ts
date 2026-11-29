// @vitest-environment jsdom
// The camera run (garden-level requirements 3.2, 3.3, 21.4; task 13.1). The fake Camera Source records its calls, so no
// test touches a camera. The denied, missing and no-media cases run through marrow's real Camera Source, with a fake
// getUserMedia that refuses, so they check the outcome each refusal gives.
import { describe, expect, it, vi } from 'vitest';
import { createCameraSource, type CameraSourceOptions, type PoseSource, type StartOutcome } from 'marrow/input';
import { createCameraRun, type CreateCameraSource } from './cameraRun';

/** A fake Camera Source: its start calls getUserMedia at once, as the real one does, and its outcome is the test's to give. */
class FakeSource implements PoseSource {
  starts = 0;
  disposed = 0;
  private finish: ((outcome: StartOutcome) => void) | null = null;
  constructor(readonly options: CameraSourceOptions) {}
  start(): Promise<StartOutcome> {
    this.starts += 1;
    void this.options.getUserMedia?.({ video: true, audio: false });
    return new Promise((resolve) => {
      this.finish = resolve;
    });
  }
  end(outcome: StartOutcome): void {
    this.finish?.(outcome);
  }
  latest(): null {
    return null;
  }
  dispose(): void {
    this.disposed += 1;
  }
}

/** A refused request, as the browser gives it: an error with a name. */
function refused(name: string): Promise<MediaStream> {
  return Promise.reject(Object.assign(new Error(name), { name }));
}

/** Runs a camera run's start with a real Camera Source, and returns the outcome it reports. */
async function outcomeOfRealSource(getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream>): Promise<StartOutcome> {
  let outcome: StartOutcome | null = null;
  const run = createCameraRun({ basePath: '/', createCameraSource, getUserMedia });
  run.start((result) => {
    outcome = result;
  });
  await vi.waitFor(() => expect(outcome).not.toBeNull());
  run.dispose();
  return outcome ?? 'no-camera';
}

describe('the camera run (requirements 3.2, 3.3, 21.4)', () => {
  it('3.2: start asks for the camera inside the call, with the base path given to the Camera Source', () => {
    const sources: FakeSource[] = [];
    const getUserMedia = vi.fn(() => new Promise<MediaStream>(() => undefined));
    const createFake: CreateCameraSource = (options) => {
      const source = new FakeSource(options);
      sources.push(source);
      return source;
    };
    const run = createCameraRun({ basePath: '/garden/', createCameraSource: createFake, getUserMedia });
    expect(getUserMedia).not.toHaveBeenCalled();
    run.start(() => undefined);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(sources[0]?.options.basePath).toBe('/garden/');
    expect(sources[0]?.starts).toBe(1);
  });

  it('3.2: the outcome of the current run reaches the caller', async () => {
    const sources: FakeSource[] = [];
    const run = createCameraRun({
      basePath: '/',
      createCameraSource: (options) => {
        const source = new FakeSource(options);
        sources.push(source);
        return source;
      },
      getUserMedia: () => new Promise<MediaStream>(() => undefined),
    });
    const outcomes: StartOutcome[] = [];
    run.start((outcome) => outcomes.push(outcome));
    sources[0]?.end('ready');
    await vi.waitFor(() => expect(outcomes).toEqual(['ready']));
    run.dispose();
  });

  it('a run replaced by a newer start reports nothing: only the newest outcome reaches the caller', async () => {
    const sources: FakeSource[] = [];
    const run = createCameraRun({
      basePath: '/',
      createCameraSource: (options) => {
        const source = new FakeSource(options);
        sources.push(source);
        return source;
      },
      getUserMedia: () => new Promise<MediaStream>(() => undefined),
    });
    const outcomes: StartOutcome[] = [];
    run.start((outcome) => outcomes.push(outcome));
    run.start((outcome) => outcomes.push(outcome));
    expect(sources[0]?.disposed).toBe(1);
    sources[0]?.end('denied');
    sources[1]?.end('ready');
    await vi.waitFor(() => expect(outcomes).toEqual(['ready']));
    run.dispose();
  });

  it('21.4: dispose disposes the current source, and a second dispose does nothing more', () => {
    const sources: FakeSource[] = [];
    const run = createCameraRun({
      basePath: '/',
      createCameraSource: (options) => {
        const source = new FakeSource(options);
        sources.push(source);
        return source;
      },
      getUserMedia: () => new Promise<MediaStream>(() => undefined),
    });
    run.start(() => undefined);
    run.dispose();
    run.dispose();
    expect(sources[0]?.disposed).toBe(1);
    expect(run.previewStream()).toBeNull();
  });

  it('3.2: the preview takes the stream of the current run, and dispose clears it', async () => {
    const stream = { getTracks: () => [] } as unknown as MediaStream;
    const onPreview = vi.fn();
    const run = createCameraRun({
      basePath: '/',
      createCameraSource: (options) => new FakeSource(options),
      getUserMedia: () => Promise.resolve(stream),
      onPreview,
    });
    run.start(() => undefined);
    await vi.waitFor(() => expect(run.previewStream()).toBe(stream));
    expect(onPreview).toHaveBeenCalled();
    run.dispose();
    expect(run.previewStream()).toBeNull();
  });

  it('3.2: a stream from a replaced run never reaches the preview', async () => {
    const streams = [
      { getTracks: () => [] },
      { getTracks: () => [] },
    ] as unknown as MediaStream[];
    const requests: Array<(stream: MediaStream) => void> = [];
    const run = createCameraRun({
      basePath: '/',
      createCameraSource: (options) => new FakeSource(options),
      getUserMedia: () =>
        new Promise<MediaStream>((resolve) => {
          requests.push(resolve);
        }),
    });
    run.start(() => undefined);
    run.start(() => undefined);
    requests[0]?.(streams[0] as MediaStream);
    requests[1]?.(streams[1] as MediaStream);
    await vi.waitFor(() => expect(run.previewStream()).toBe(streams[1]));
    run.dispose();
  });
});

describe('the camera outcomes of the real Camera Source (requirements 3.3)', () => {
  it('3.3: a denied camera reports denied', async () => {
    expect(await outcomeOfRealSource(() => refused('NotAllowedError'))).toBe('denied');
  });

  it('3.3: a missing camera reports no-camera', async () => {
    expect(await outcomeOfRealSource(() => refused('NotFoundError'))).toBe('no-camera');
  });

  it('3.3: without a media API the outcome is no-camera, and nothing throws', async () => {
    const devices = globalThis.navigator as Navigator & { mediaDevices?: unknown };
    const hadDevices = 'mediaDevices' in devices;
    const original = devices.mediaDevices;
    Reflect.deleteProperty(devices, 'mediaDevices');
    try {
      const outcome = await outcomeOfRealSource((constraints) => navigator.mediaDevices.getUserMedia(constraints));
      expect(outcome).toBe('no-camera');
    } finally {
      if (hadDevices) Object.defineProperty(devices, 'mediaDevices', { value: original, configurable: true });
    }
  });
});
