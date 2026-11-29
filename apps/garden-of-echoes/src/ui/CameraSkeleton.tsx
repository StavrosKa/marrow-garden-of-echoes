// The skeleton over the camera preview (commit C; approved). It shows what the tracker sees: a dot for each valid landmark of
// the nose, the shoulders and the wrists, a line between the shoulders, and a line from each shoulder to its wrist. Invalid
// landmarks and the lines that need them are hidden. The overlay has the same box as the preview and the same mirror
// (scaleX(-1), in camera.css), so the dots line up with the picture. The dots and lines are written on each animation frame
// through refs, so React does not render during the loop. Both arms are drawn the same way.
import { useEffect, useRef, type ReactElement } from 'react';
import type { Landmark, PoseFrame } from 'marrow/core';
import { CameraPreview } from 'marrow/react';
import { browserFrames } from './frames';
import './camera.css';

/** The largest width of the camera preview in CSS px (garden-level 13.1; the playground uses the same value). */
export const PREVIEW_MAX_PX = 320;
/** The radius of a landmark dot, in the overlay's units (the overlay is 1 by 1 over the camera frame). */
const DOT_RADIUS = 0.012;
const VISIBLE = 'visible';
const HIDDEN = 'hidden';

type Point = keyof PoseFrame['landmarks'];
const POINTS: readonly Point[] = ['nose', 'leftShoulder', 'rightShoulder', 'leftWrist', 'rightWrist'];
const LINES: readonly [Point, Point, 'shoulders' | 'leftArm' | 'rightArm'][] = [
  ['leftShoulder', 'rightShoulder', 'shoulders'],
  ['leftShoulder', 'leftWrist', 'leftArm'],
  ['rightShoulder', 'rightWrist', 'rightArm'],
];

/** The elements the loop writes, by landmark and by line. Filled by the refs of the first render. */
interface Nodes {
  readonly dots: Partial<Record<Point, SVGCircleElement>>;
  readonly lines: Partial<Record<'shoulders' | 'leftArm' | 'rightArm', SVGLineElement>>;
}

function show(element: Element | undefined, visible: boolean): void {
  element?.setAttribute('visibility', visible ? VISIBLE : HIDDEN);
}

/** Writes one frame: the dots, then the lines. A null frame hides everything. */
export function paintSkeleton(nodes: Nodes, frame: PoseFrame | null): void {
  for (const point of POINTS) {
    const dot = nodes.dots[point];
    const landmark: Landmark | undefined = frame?.landmarks[point];
    const valid = landmark?.valid === true;
    if (dot !== undefined && landmark !== undefined && valid) {
      dot.setAttribute('cx', String(landmark.pos.x));
      dot.setAttribute('cy', String(landmark.pos.y));
    }
    show(dot, valid);
  }
  for (const [from, to, name] of LINES) {
    const line = nodes.lines[name];
    const a = frame?.landmarks[from];
    const b = frame?.landmarks[to];
    const valid = a?.valid === true && b?.valid === true;
    if (line !== undefined && a !== undefined && b !== undefined && valid) {
      line.setAttribute('x1', String(a.pos.x));
      line.setAttribute('y1', String(a.pos.y));
      line.setAttribute('x2', String(b.pos.x));
      line.setAttribute('y2', String(b.pos.y));
    }
    show(line, valid);
  }
}

export interface CameraSkeletonProps {
  readonly stream: MediaStream;
  /** The newest camera frame, read on every animation frame. Null before the first frame. */
  readonly frameOf: () => PoseFrame | null;
  readonly maxWidth?: number;
}

export function CameraSkeleton({ stream, frameOf, maxWidth = PREVIEW_MAX_PX }: CameraSkeletonProps): ReactElement {
  // One set of nodes for the life of the overlay: the ref callbacks fill it, and the loop writes it.
  const nodes = useRef<Nodes>({ dots: {}, lines: {} });
  const readFrame = useRef(frameOf);
  readFrame.current = frameOf;

  useEffect(() => {
    let alive = true;
    let handle = 0;
    let shown: PoseFrame | null | undefined;
    const tick = (): void => {
      if (!alive) return;
      const frame = readFrame.current();
      // A frame is painted once: the same object as the last one changes nothing (the loop reads each frame).
      if (frame !== shown) {
        shown = frame;
        paintSkeleton(nodes.current, frame);
      }
      handle = browserFrames.request(tick);
    };
    handle = browserFrames.request(tick);
    return () => {
      alive = false;
      browserFrames.cancel(handle);
    };
  }, []);

  return (
    <div className="garden-preview-box">
      <CameraPreview stream={stream} maxWidth={maxWidth} />
      <svg className="garden-skeleton" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        <line ref={(el) => setLine(nodes.current.lines, 'shoulders', el)} className="garden-skeleton__line" />
        <line ref={(el) => setLine(nodes.current.lines, 'leftArm', el)} className="garden-skeleton__line" />
        <line ref={(el) => setLine(nodes.current.lines, 'rightArm', el)} className="garden-skeleton__line" />
        {POINTS.map((point) => (
          <circle
            key={point}
            ref={(el) => setDot(nodes.current.dots, point, el)}
            r={DOT_RADIUS}
            className="garden-skeleton__dot"
          />
        ))}
      </svg>
    </div>
  );
}

function setDot(dots: Nodes['dots'], point: Point, element: SVGCircleElement | null): void {
  if (element === null) delete dots[point];
  else dots[point] = element;
}

function setLine(lines: Nodes['lines'], name: 'shoulders' | 'leftArm' | 'rightArm', element: SVGLineElement | null): void {
  if (element === null) delete lines[name];
  else lines[name] = element;
}
