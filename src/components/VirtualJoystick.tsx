import { useCallback, useRef, useState } from 'react';

interface VirtualJoystickProps {
  mode: 'vehicle' | 'foot';
  onChange: (x: number, y: number) => void;
}

const OUTER_RADIUS = 56;
const KNOB_RADIUS = 24;
const MAX_TRAVEL = OUTER_RADIUS - KNOB_RADIUS + 10;

export function VirtualJoystick({ mode, onChange }: VirtualJoystickProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  // Floating/movable center relative to the left thumb zone
  const [active, setActive] = useState(false);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateVector = useCallback(
    (clientX: number, clientY: number, base: { x: number; y: number }) => {
      const dx = clientX - base.x;
      const dy = clientY - base.y;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, MAX_TRAVEL);
      const angle = Math.atan2(dy, dx);

      const ox = Math.cos(angle) * clampedDist;
      const oy = Math.sin(angle) * clampedDist;
      setKnobOffset({ x: ox, y: oy });

      // Normalize to [-1, 1] with gentle 8% deadzone; +y means UP/FORWARD
      const normMag = clampedDist / MAX_TRAVEL;
      if (normMag < 0.08) {
        onChange(0, 0);
      } else {
        const scaled = (normMag - 0.08) / 0.92;
        onChange(Math.cos(angle) * scaled, -Math.sin(angle) * scaled);
      }
    },
    [onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return;

    // Place floating joystick center right where the user touched/clicked (clamped inside zone)
    const relX = Math.max(OUTER_RADIUS, Math.min(rect.width - OUTER_RADIUS, e.clientX - rect.left));
    const relY = Math.max(OUTER_RADIUS, Math.min(rect.height - OUTER_RADIUS, e.clientY - rect.top));

    setOrigin({ x: relX, y: relY });
    setActive(true);
    setKnobOffset({ x: 0, y: 0 });
    onChange(0, 0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !origin || !zoneRef.current) return;
    e.stopPropagation();
    const rect = zoneRef.current.getBoundingClientRect();
    updateVector(e.clientX, e.clientY, {
      x: rect.left + origin.x,
      y: rect.top + origin.y,
    });
  };

  const releaseStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    pointerIdRef.current = null;
    setActive(false);
    setOrigin(null);
    setKnobOffset({ x: 0, y: 0 });
    onChange(0, 0);
  };

  // Resting position inside the 196x196 movable touch zone
  const baseX = origin ? origin.x : 84;
  const baseY = origin ? origin.y : 112;

  return (
    <div
      ref={zoneRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={releaseStick}
      onPointerCancel={releaseStick}
      aria-label="Movable analog movement joystick"
      style={{ touchAction: 'none' }}
      className="pointer-events-auto relative w-[196px] h-[196px] select-none cursor-grab active:cursor-grabbing"
    >
      {/* Floating / Movable Outer Ring */}
      <div
        style={{
          width: OUTER_RADIUS * 2,
          height: OUTER_RADIUS * 2,
          transform: `translate(${baseX - OUTER_RADIUS}px, ${baseY - OUTER_RADIUS}px)`,
        }}
        className={`absolute top-0 left-0 rounded-full border transition-colors duration-100 flex items-center justify-center ${
          active
            ? 'bg-[#0b101c]/80 border-cyan-400/75 shadow-[0_0_24px_rgba(6,182,212,0.22)]'
            : 'bg-[#0b101c]/65 border-white/20'
        }`}
      >
        {/* Cardinal directional ticks */}
        <span className="absolute top-2 text-[9px] font-mono-num text-slate-400">
          {mode === 'vehicle' ? 'GAS' : 'FWD'}
        </span>
        <span className="absolute bottom-2 text-[9px] font-mono-num text-slate-400">
          {mode === 'vehicle' ? 'REV' : 'BCK'}
        </span>
        <span className="absolute left-2.5 text-[9px] font-mono-num text-slate-500">L</span>
        <span className="absolute right-2.5 text-[9px] font-mono-num text-slate-500">R</span>

        {/* Inner guide ring */}
        <div className="w-12 h-12 rounded-full border border-white/10 pointer-events-none" />

        {/* Movable Analog Thumb Knob */}
        <div
          style={{
            width: KNOB_RADIUS * 2,
            height: KNOB_RADIUS * 2,
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className={`absolute rounded-full border-2 flex items-center justify-center transition-colors duration-75 ${
            active
              ? 'bg-cyan-400/90 border-white shadow-lg'
              : 'bg-slate-200/85 border-cyan-400/70 shadow-md'
          }`}
        >
          <div className="w-3 h-3 rounded-full bg-slate-900/70" />
        </div>
      </div>

      {/* Subtle hint caption beneath resting ring */}
      {!active && (
        <div className="absolute bottom-0 left-3 text-[10px] font-medium text-slate-400 pointer-events-none">
          Drag anywhere to {mode === 'vehicle' ? 'drive' : 'move'}
        </div>
      )}
    </div>
  );
}
