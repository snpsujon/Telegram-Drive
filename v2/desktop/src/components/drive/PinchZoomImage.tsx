import { useCallback, useRef, useState } from "react";

type Props = {
  src: string;
  alt: string;
  className?: string;
};

function touchDistance(touches: React.TouchList): number {
  if (touches.length < 2) return 0;
  const a = touches.item(0);
  const b = touches.item(1);
  if (!a || !b) return 0;
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/** Pinch-to-zoom and pan for image preview on touch devices. */
export function PinchZoomImage({ src, alt, className = "" }: Props) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const pinchStartRef = useRef({ dist: 0, scale: 1 });
  const panStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const lastTapRef = useRef(0);

  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartRef.current = {
          dist: touchDistance(e.touches),
          scale,
        };
        return;
      }
      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapRef.current < 300) {
          reset();
          lastTapRef.current = 0;
          return;
        }
        lastTapRef.current = now;
        panStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          ox: offset.x,
          oy: offset.y,
        };
      }
    },
    [offset.x, offset.y, reset, scale]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 2) {
        const dist = touchDistance(e.touches);
        if (pinchStartRef.current.dist > 0) {
          const next = Math.min(
            4,
            Math.max(1, (pinchStartRef.current.scale * dist) / pinchStartRef.current.dist)
          );
          setScale(next);
        }
        e.preventDefault();
        return;
      }
      if (e.touches.length === 1 && scale > 1) {
        setOffset({
          x: panStartRef.current.ox + (e.touches[0].clientX - panStartRef.current.x),
          y: panStartRef.current.oy + (e.touches[0].clientY - panStartRef.current.y),
        });
        e.preventDefault();
      }
    },
    [scale]
  );

  const onTouchEnd = useCallback(() => {
    pinchStartRef.current = { dist: 0, scale: 1 };
    if (scale < 1.05) reset();
  }, [reset, scale]);

  return (
    <div
      className={`flex max-h-[80vh] w-full touch-none items-center justify-center overflow-hidden ${className}`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="max-h-[80vh] max-w-full select-none object-contain transition-transform duration-75"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
        }}
      />
    </div>
  );
}
