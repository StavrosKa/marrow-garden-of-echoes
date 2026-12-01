// The play area (garden-level requirements 13.1, 13.2). It is the box the scene and the pointer share: a true 16:9 box,
// centred, as large as fits in the space the stage leaves below its rows. That space is a frame that fills the rest of the
// stage's column (setup.css .garden-stage) and is a size container, so the box reads its width and height (cqw, cqh)
// whatever rows the stage shows. `touch-action: none` stops a touch move from scrolling the page or cancelling the touch
// (Req 13.1). Overflow is hidden so the canvas, which the Scene Manager sizes from this box, cannot make the box taller
// than its aspect.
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
    <div className="garden-play-frame" style={{ flex: '1 1 0', minHeight: 0, containerType: 'size' }}>
      <div
        ref={areaRef}
        data-testid="play-area"
        className="garden-play"
        style={{
          position: 'relative',
          width: `min(100cqw, calc(100cqh * ${aspect}))`,
          aspectRatio: `${aspect}`,
          margin: '0 auto',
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
