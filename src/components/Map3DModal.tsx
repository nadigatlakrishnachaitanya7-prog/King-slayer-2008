import { useEffect, useRef, useState } from 'react';
import { Compass, MapPin, Navigation, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { MinimapEntity } from '../types/game';
import { BuildingColliderBox, ROAD_COORDS } from '../game/cityBuilder';

interface Map3DModalProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: MinimapEntity[];
  buildings: BuildingColliderBox[];
  onClose: () => void;
  onFastTravel: (x: number, z: number, label: string) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
}

const LANDMARKS = [
  { id: 'downtown', name: 'Helios Downtown Plaza', x: 18, z: -22, color: '#38bdf8' },
  { id: 'waterfront', name: 'Solara Waterfront Bay', x: 120, z: -12, color: '#22d3ee' },
  { id: 'spire', name: 'Neon Spire District', x: -60, z: -78, color: '#f43f5e' },
  { id: 'stunt', name: 'Apex Stunt & Demolition Park', x: -60, z: 88, color: '#f59e0b' },
];

export function Map3DModal({
  playerX,
  playerZ,
  playerYaw,
  entities,
  buildings,
  onClose,
  onFastTravel,
  onSetWaypoint,
}: Map3DModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [orbitYaw, setOrbitYaw] = useState(-0.62);
  const [tilt, setTilt] = useState(0.56); // 0.35 (steep 3D horizon) to 0.92 (near top-down)
  const [zoom, setZoom] = useState(1.15);
  const [selectedPin, setSelectedPin] = useState<{ x: number; z: number; label: string } | null>(null);

  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const cx = width * 0.5;
    const cy = height * 0.54;
    const baseScale = (Math.min(width, height) / 360) * zoom;
    const hScale = baseScale * 0.85 * (1.15 - tilt);

    const cosA = Math.cos(orbitYaw);
    const sinA = Math.sin(orbitYaw);

    const project = (wx: number, wy: number, wz: number) => {
      const rx = wx * cosA - wz * sinA;
      const rz = wx * sinA + wz * cosA;
      return {
        x: cx + rx * baseScale,
        y: cy + rz * baseScale * tilt - wy * hScale,
        depth: rz,
      };
    };

    ctx.clearRect(0, 0, width, height);

    // Architectural dark gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#070d18');
    bg.addColorStop(1, '#101b2e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Coastal Peninsula Base Slab (with 3D thickness edge)
    const slabTop = [
      project(-175, 0, -175),
      project(146, 0, -175),
      project(146, 0, 175),
      project(-175, 0, 175),
    ];
    const slabBot = [
      project(-175, -10, -175),
      project(146, -10, -175),
      project(146, -10, 175),
      project(-175, -10, 175),
    ];

    // Ocean Bay Plane
    const oceanPts = [
      project(142, -2, -210),
      project(255, -2, -210),
      project(255, -2, 210),
      project(142, -2, 210),
    ];
    ctx.fillStyle = 'rgba(11, 79, 108, 0.55)';
    ctx.beginPath();
    ctx.moveTo(oceanPts[0].x, oceanPts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(oceanPts[i].x, oceanPts[i].y);
    ctx.closePath();
    ctx.fill();

    // Peninsula 3D side skirt
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(slabTop[i].x, slabTop[i].y);
      ctx.lineTo(slabTop[j].x, slabTop[j].y);
      ctx.lineTo(slabBot[j].x, slabBot[j].y);
      ctx.lineTo(slabBot[i].x, slabBot[i].y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#142033';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(slabTop[0].x, slabTop[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(slabTop[i].x, slabTop[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Illuminated 3D Road Grid
    for (const r of ROAD_COORDS) {
      const a1 = project(r, 0.3, -155);
      const a2 = project(r, 0.3, 155);
      ctx.strokeStyle = '#24344d';
      ctx.lineWidth = Math.max(4, 11 * baseScale);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      const b1 = project(-155, 0.3, r);
      const b2 = project(155, 0.3, r);
      ctx.strokeStyle = '#24344d';
      ctx.lineWidth = Math.max(4, 11 * baseScale);
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }

    // Depth-sorted 3D Extruded Skyscrapers
    const sorted = buildings
      .map((b) => {
        const bx = (b.minX + b.maxX) * 0.5;
        const bz = (b.minZ + b.maxZ) * 0.5;
        return { b, depth: project(bx, 0, bz).depth };
      })
      .sort((a, b) => a.depth - b.depth);

    for (const { b } of sorted) {
      const h = b.height * 0.85;
      const base = [
        project(b.minX, 0, b.minZ),
        project(b.maxX, 0, b.minZ),
        project(b.maxX, 0, b.maxZ),
        project(b.minX, 0, b.maxZ),
      ];
      const top = [
        project(b.minX, h, b.minZ),
        project(b.maxX, h, b.minZ),
        project(b.maxX, h, b.maxZ),
        project(b.minX, h, b.maxZ),
      ];

      // Draw all 4 walls sorted back-to-front per prism
      const faces = [0, 1, 2, 3].map((i) => {
        const j = (i + 1) % 4;
        return { i, j, depth: (base[i].depth + base[j].depth) * 0.5 };
      });
      faces.sort((a, b) => a.depth - b.depth);

      for (const f of faces) {
        ctx.fillStyle = f.i % 2 === 0 ? 'rgba(30, 52, 82, 0.92)' : 'rgba(18, 33, 56, 0.94)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(base[f.i].x, base[f.i].y);
        ctx.lineTo(base[f.j].x, base[f.j].y);
        ctx.lineTo(top[f.j].x, top[f.j].y);
        ctx.lineTo(top[f.i].x, top[f.i].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Roof cap with height-based cyan/amber architectural luminance
      ctx.fillStyle = h > 36 ? 'rgba(56, 189, 248, 0.42)' : 'rgba(71, 102, 140, 0.82)';
      ctx.strokeStyle = h > 36 ? 'rgba(125, 211, 252, 0.75)' : 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      ctx.lineTo(top[1].x, top[1].y);
      ctx.lineTo(top[2].x, top[2].y);
      ctx.lineTo(top[3].x, top[3].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Draw Live World Entities on 3D Map
    for (const e of entities) {
      const pt = project(e.x, 1, e.z);
      if (e.kind === 'mission') {
        const topPt = project(e.x, 56, e.z);
        const grad = ctx.createLinearGradient(topPt.x, topPt.y, pt.x, pt.y);
        grad.addColorStop(0, 'rgba(34, 211, 238, 0)');
        grad.addColorStop(1, 'rgba(34, 211, 238, 0.95)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(topPt.x, topPt.y);
        ctx.stroke();

        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'ramp') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(pt.x - 3.5, pt.y - 3.5, 7, 7);
      } else if (e.kind === 'police') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (e.kind === 'vehicle') {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Selected Custom Pin (Gold 3D Spire)
    if (selectedPin) {
      const pBase = project(selectedPin.x, 0, selectedPin.z);
      const pTop = project(selectedPin.x, 48, selectedPin.z);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pBase.x, pBase.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(pTop.x, pTop.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw 3D District Landmarks
    ctx.font = '600 11px "Oxanium", sans-serif';
    ctx.textAlign = 'center';
    for (const lm of LANDMARKS) {
      const p = project(lm.x, 38, lm.z);
      const b = project(lm.x, 0, lm.z);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      ctx.fillStyle = 'rgba(11, 16, 28, 0.88)';
      const tw = ctx.measureText(lm.name).width + 14;
      ctx.fillRect(p.x - tw / 2, p.y - 16, tw, 18);
      ctx.strokeStyle = lm.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - tw / 2, p.y - 16, tw, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(lm.name, p.x, p.y - 3);
    }

    // Draw Live Player 3D Beacon & Heading Arrow
    const plBase = project(playerX, 0, playerZ);
    const plTip = project(playerX + Math.sin(playerYaw) * 14, 2, playerZ + Math.cos(playerYaw) * 14);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(plBase.x, plBase.y);
    ctx.lineTo(plTip.x, plTip.y);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(plBase.x, plBase.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [orbitYaw, tilt, zoom, playerX, playerZ, playerYaw, entities, buildings, selectedPin]);

  const unprojectToGround = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * canvas.width;
    const sy = ((clientY - rect.top) / rect.height) * canvas.height;

    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.54;
    const baseScale = (Math.min(canvas.width, canvas.height) / 360) * zoom;

    const rx = (sx - cx) / baseScale;
    const rz = (sy - cy) / (baseScale * tilt);

    const cosA = Math.cos(-orbitYaw);
    const sinA = Math.sin(-orbitYaw);
    const wx = rx * cosA - rz * sinA;
    const wz = rx * sinA + rz * cosA;
    return {
      x: Math.max(-145, Math.min(138, Math.round(wx))),
      z: Math.max(-145, Math.min(145, Math.round(wz))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    movedRef.current = false;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    if (Math.hypot(dx, dy) > 4) movedRef.current = true;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    setOrbitYaw((prev) => prev + dx * 0.008);
    setTilt((prev) => Math.max(0.35, Math.min(0.92, prev + dy * 0.003)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    draggingRef.current = false;
    if (!movedRef.current) {
      const pt = unprojectToGround(e.clientX, e.clientY);
      if (pt) {
        setSelectedPin({ x: pt.x, z: pt.z, label: `Coordinates (${pt.x}, ${pt.z})` });
      }
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#050810]/85 flex items-center justify-center p-2.5 sm:p-5">
      <div className="bg-[#0d1424] border border-white/15 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-wide flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span>Solara Bay 3D Holographic Map</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Drag to rotate & tilt 3D skyline · Tap anywhere to drop a GPS beacon or Fast Travel
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D map"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive 3D Map Viewport */}
        <div className="relative flex-1 min-h-[300px] sm:min-h-[420px] bg-[#070d18]">
          <canvas
            ref={canvasRef}
            width={880}
            height={520}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="w-full h-full object-contain cursor-grab active:cursor-grabbing"
          />

          {/* Zoom & Rotate Quick Controls */}
          <div className="absolute top-3 right-3 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.0, z + 0.25))}
              aria-label="Zoom in"
              className="w-10 h-10 rounded-lg bg-[#0b101c]/90 border border-white/15 text-slate-100 flex items-center justify-center hover:border-cyan-400"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
              aria-label="Zoom out"
              className="w-10 h-10 rounded-lg bg-[#0b101c]/90 border border-white/15 text-slate-100 flex items-center justify-center hover:border-cyan-400"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setOrbitYaw(-0.62);
                setTilt(0.56);
                setZoom(1.15);
              }}
              aria-label="Reset 3D angle"
              className="w-10 h-10 rounded-lg bg-[#0b101c]/90 border border-white/15 text-slate-100 flex items-center justify-center hover:border-cyan-400"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>

          {/* Selected Pin Action Bar */}
          {selectedPin && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#0b101c]/95 border border-amber-400/50 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-center gap-2.5 shadow-xl max-w-[92%]">
              <span className="text-xs font-medium text-amber-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                {selectedPin.label}
              </span>
              <button
                type="button"
                onClick={() => {
                  onSetWaypoint(selectedPin.x, selectedPin.z, selectedPin.label);
                  onClose();
                }}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white whitespace-nowrap"
              >
                Set GPS Beacon
              </button>
              <button
                type="button"
                onClick={() => {
                  onFastTravel(selectedPin.x, selectedPin.z, selectedPin.label);
                  onClose();
                }}
                className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" />
                Fast Travel
              </button>
            </div>
          )}
        </div>

        {/* District Quick-Select Footer */}
        <div className="px-4 py-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#0b101c]">
          <div className="flex flex-wrap items-center gap-1.5">
            {LANDMARKS.map((lm) => (
              <button
                key={lm.id}
                type="button"
                onClick={() => setSelectedPin({ x: lm.x, z: lm.z, label: lm.name })}
                className="px-2.5 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap"
              >
                {lm.name}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-3">
            <span>White: You</span>
            <span>·</span>
            <span className="text-cyan-300">Cyan: Contract</span>
            <span>·</span>
            <span className="text-emerald-400">Green: Ramp</span>
          </div>
        </div>
      </div>
    </div>
  );
}
