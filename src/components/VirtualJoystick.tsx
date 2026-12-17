import React, { useCallback, useRef, useState } from 'react';

interface VirtualJoystickProps {
  onMove: (x: number, y: number) => void;
}

const MAX_RADIUS = 32;
const DEADZONE = 0.08;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onMove }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [thumb, setThumb] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;

      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      if (dist > MAX_RADIUS) {
        dx = (dx / dist) * MAX_RADIUS;
        dy = (dy / dist) * MAX_RADIUS;
      }

      setThumb({ x: dx, y: dy });

      const nx = dx / MAX_RADIUS;
      const ny = -dy / MAX_RADIUS;
      const mag = Math.hypot(nx, ny);
      if (mag < DEADZONE) {
        onMove(0, 0);
      } else {
        onMove(nx, ny);
      }
    },
    [onMove]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported pointer capture
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== e.pointerId) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setIsDragging(false);
    setThumb({ x: 0, y: 0 });
    onMove(0, 0);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  return (
    <div
      ref={baseRef}
      dir="ltr"
      role="application"
      aria-label="عصا التحكم بالمشي"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      className="relative flex h-[98px] w-[98px] sm:h-[106px] sm:w-[106px] touch-none select-none items-center justify-center rounded-full mirage-glass-subtle cursor-grab active:cursor-grabbing"
    >
      {/* Crisp subtle inner guide ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-11 w-11 rounded-full border border-[#1E2429]/18 bg-[#FAF8F5]/20"
      />

      {/* Crisp cardinal guide ticks */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 h-1.5 w-1.5 rounded-full bg-[#1E2429]/45 shadow-[0_0_2px_rgba(255,255,255,0.85)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 h-1.5 w-1.5 rounded-full bg-[#1E2429]/45 shadow-[0_0_2px_rgba(255,255,255,0.85)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full bg-[#1E2429]/45 shadow-[0_0_2px_rgba(255,255,255,0.85)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 h-1.5 w-1.5 rounded-full bg-[#1E2429]/45 shadow-[0_0_2px_rgba(255,255,255,0.85)]"
      />

      {/* Clearly visible smooth frosted pearl thumb knob */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-10 w-10 rounded-full bg-[#FAF8F5] shadow-[0_3px_12px_rgba(11,14,18,0.28),inset_0_1px_2px_rgba(255,255,255,0.95)] transition-[border-color,box-shadow] duration-150 ${
          isDragging
            ? 'border-2 border-[#4A7488] ring-2 ring-[#7FA6B8]/40'
            : 'border border-[#1E2429]/28'
        }`}
        style={{
          transform: `translate3d(${thumb.x}px, ${thumb.y}px, 0)`,
          transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
    </div>
  );
};
