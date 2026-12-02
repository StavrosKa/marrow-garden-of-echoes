// The play area (garden-level requirements 13.1, 13.2). It is the box the scene and the pointer share: a true 16:9 box
// that covers the whole window. The frame fills the stage and is a size container, so the box reads its width and height
// (cqw, cqh) and takes the larger of the two fits, centred; the frame crops what falls outside, as a cover image does.
// The pointer source maps from the box's on-screen rectangle, so the crop keeps the pointer and the scene together.
// `touch-action: none` stops a touch move from scrolling the page or cancelling the touch (Req 13.1). Overflow is hidden
// so the canvas, which the Scene Manager sizes from this box, cannot make the box taller than its aspect.
import type { ReactElement, ReactNode, Ref } from 'react';

export interface PlayAreaProps {
  /** Width over height of the box. */
  readonly aspect: number;
  readonly areaRef?: Ref<HTMLDivElement>;
  readonly onPointerDown?: () => void;
  readonly children?: ReactNode;
}

export function PlayArea({ aspect, areaRef, onPointerDown, children }: PlayAreaProps): ReactElement {
  return (
    <div
      className="garden-play-frame"
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', containerType: 'size' }}
    >
      <div
        ref={areaRef}
        data-testid="play-area"
        className="garden-play"
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: `max(100cqw, calc(100cqh * ${aspect}))`,
          aspectRatio: `${aspect}`,
          transform: 'translate(-50%, -50%)',
          overflow: 'hidden',
          touchAction: 'none',
        }}
        onPointerDown={onPointerDown}
      >
        {children}
      </div>
    </div>
  );
}
