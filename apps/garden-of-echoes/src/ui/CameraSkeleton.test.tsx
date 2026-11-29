// @vitest-environment jsdom
// The skeleton over the camera preview (commit C). Every frame is a fake, and each animation frame is run by hand. The overlay
// is checked through the attributes the loop writes: a moved wrist moves its dot, an invalid wrist hides its dot and its arm,
// both arms are drawn the same way, and the loop itself causes no React render.
import { act, render } from '@testing-library/react';
import { Profiler } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoseFrame, Vec2 } from 'marrow/core';
import { MarrowCopyProvider } from 'marrow/react';
import { gardenMarrowCopy } from '../copy/gardenMarrowCopy';
import { CameraSkeleton } from './CameraSkeleton';

const hoisted = vi.hoisted(() => ({ frames: new Map<number, (t: number) => void>(), next: 1 }));

vi.mock('./frames', () => ({
  browserFrames: {
    request: (callback: (t: number) => void) => {
      const handle = hoisted.next;
      hoisted.next += 1;
      hoisted.frames.set(handle, callback);
      return handle;
    },
    cancel: (handle: number) => {
      hoisted.frames.delete(handle);
    },
  },
}));

const ABSENT = { pos: { x: 0, y: 0 }, valid: false };

/** A frame with the given landmark positions (null: the landmark is invalid). The nose sits above the shoulders. */
function frameWith(options: { leftWrist?: Vec2 | null; rightWrist?: Vec2 | null; shoulders?: boolean }): PoseFrame {
  const at = (p: Vec2 | null | undefined) => (p === null || p === undefined ? ABSENT : { pos: p, valid: true });
  return {
    t: 0,
    aspect: 4 / 3,
    landmarks: {
      leftWrist: at(options.leftWrist),
      rightWrist: at(options.rightWrist),
      nose: { pos: { x: 0.5, y: 0.3 }, valid: true },
      leftShoulder: options.shoulders === false ? ABSENT : { pos: { x: 0.6, y: 0.5 }, valid: true },
      rightShoulder: options.shoulders === false ? ABSENT : { pos: { x: 0.4, y: 0.5 }, valid: true },
    },
  };
}

/** Runs every queued animation frame once. */
function runFrames(): void {
  const callbacks = [...hoisted.frames.values()];
  hoisted.frames.clear();
  act(() => {
    for (const callback of callbacks) callback(0);
  });
}

/** Mounts the overlay over a fake stream, reading the frame the test sets. */
function mount(initial: PoseFrame | null, renders: { count: number }) {
  let current: PoseFrame | null = initial;
  const stream = { getTracks: () => [] } as unknown as MediaStream;
  const view = render(
    <MarrowCopyProvider value={gardenMarrowCopy}>
      <Profiler id="skeleton" onRender={() => (renders.count += 1)}>
        <CameraSkeleton stream={stream} frameOf={() => current} />
      </Profiler>
    </MarrowCopyProvider>,
  );
  const dot = (name: string) => view.container.querySelector<SVGCircleElement>(`circle.garden-skeleton__dot[data-point="${name}"]`);
  return {
    set(frame: PoseFrame | null) {
      current = frame;
    },
    dots: view.container.querySelectorAll('circle.garden-skeleton__dot'),
    lines: view.container.querySelectorAll<SVGLineElement>('line.garden-skeleton__line'),
    dot,
    unmount: view.unmount,
  };
}

/** The dots and lines are identified by their order in the overlay: nose, shoulders, wrists; then the three lines. */
function named(view: ReturnType<typeof mount>) {
  const [nose, leftShoulder, rightShoulder, leftWrist, rightWrist] = [...view.dots];
  const [shoulders, leftArm, rightArm] = [...view.lines];
  return { nose, leftShoulder, rightShoulder, leftWrist, rightWrist, shoulders, leftArm, rightArm };
}

beforeEach(() => {
  hoisted.frames.clear();
});

describe('the skeleton over the preview (commit C)', () => {
  it('a moved wrist moves its dot to the new position of the frame', () => {
    const renders = { count: 0 };
    const view = mount(frameWith({ rightWrist: { x: 0.3, y: 0.5 } }), renders);
    const dots = named(view);
    runFrames();
    expect(Number(dots.rightWrist?.getAttribute('cx'))).toBeCloseTo(0.3, 6);
    view.set(frameWith({ rightWrist: { x: 0.6, y: 0.4 } }));
    runFrames();
    expect(Number(dots.rightWrist?.getAttribute('cx'))).toBeCloseTo(0.6, 6);
    expect(Number(dots.rightWrist?.getAttribute('cy'))).toBeCloseTo(0.4, 6);
  });

  it('an invalid wrist hides its dot and its arm line, and the other arm stays drawn', () => {
    const renders = { count: 0 };
    const view = mount(frameWith({ leftWrist: { x: 0.7, y: 0.6 }, rightWrist: null }), renders);
    runFrames();
    const dots = named(view);
    expect(dots.rightWrist?.getAttribute('visibility')).toBe('hidden');
    expect(dots.rightArm?.getAttribute('visibility')).toBe('hidden');
    expect(dots.leftWrist?.getAttribute('visibility')).toBe('visible');
    expect(dots.leftArm?.getAttribute('visibility')).toBe('visible');
  });

  it('both arms are drawn the same way: each wrist dot and each shoulder-to-wrist line take the same coordinates', () => {
    const renders = { count: 0 };
    const view = mount(frameWith({ leftWrist: { x: 0.8, y: 0.6 }, rightWrist: { x: 0.2, y: 0.6 } }), renders);
    runFrames();
    const dots = named(view);
    expect(dots.leftArm?.getAttribute('x2')).toBe(dots.leftWrist?.getAttribute('cx'));
    expect(dots.leftArm?.getAttribute('y2')).toBe(dots.leftWrist?.getAttribute('cy'));
    expect(dots.rightArm?.getAttribute('x2')).toBe(dots.rightWrist?.getAttribute('cx'));
    expect(dots.rightArm?.getAttribute('y2')).toBe(dots.rightWrist?.getAttribute('cy'));
    expect(dots.leftArm?.getAttribute('x1')).toBe(dots.leftShoulder?.getAttribute('cx'));
    expect(dots.rightArm?.getAttribute('x1')).toBe(dots.rightShoulder?.getAttribute('cx'));
    expect(dots.leftArm?.getAttribute('visibility')).toBe('visible');
    expect(dots.rightArm?.getAttribute('visibility')).toBe('visible');
  });

  it('the shoulder line is shown only while both shoulders are valid', () => {
    const renders = { count: 0 };
    const view = mount(frameWith({ shoulders: false }), renders);
    runFrames();
    expect(named(view).shoulders?.getAttribute('visibility')).toBe('hidden');
    view.set(frameWith({}));
    runFrames();
    expect(named(view).shoulders?.getAttribute('visibility')).toBe('visible');
  });

  it('no frame yet hides every dot and line', () => {
    const renders = { count: 0 };
    const view = mount(null, renders);
    runFrames();
    for (const element of [...view.dots, ...view.lines]) expect(element.getAttribute('visibility')).toBe('hidden');
  });

  it('the loop causes no React render: frames change the attributes, and the render count does not move', () => {
    const renders = { count: 0 };
    const view = mount(frameWith({}), renders);
    runFrames();
    const afterMount = renders.count;
    for (let i = 0; i < 20; i++) {
      view.set(frameWith({ rightWrist: { x: 0.1 + i * 0.02, y: 0.5 } }));
      runFrames();
    }
    expect(renders.count).toBe(afterMount);
    expect(Number(named(view).rightWrist?.getAttribute('cx'))).toBeCloseTo(0.1 + 19 * 0.02, 6);
  });

  it('the overlay takes the preview\'s mirror, so the dots line up with the picture (camera.css)', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const css = readFileSync(path.join(here, 'camera.css'), 'utf8');
    const rule = css.match(/\.garden-skeleton\s*\{[^}]*\}/);
    expect(rule?.[0]).toContain('scaleX(-1)');
  });
});
