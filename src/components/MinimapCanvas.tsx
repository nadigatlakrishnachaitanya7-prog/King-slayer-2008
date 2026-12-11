import { useEffect, useRef } from 'react';
import { MinimapEntity } from '../types/game';
import { BuildingColliderBox, ROAD_COORDS } from '../game/cityBuilder';
import { Maximize2 } from 'lucide-react';

interface MinimapCanvasProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: MinimapEntity[];
  buildings: BuildingColliderBox[];
  district: string;
  onExpand3DMap: () => void;
}

/**
 * Live 3D Isometric Extruded City Radar Minimap.
 * Renders tilted 3D skyscraper prisms, coastal bay, illuminated road avenues,
 * floating 3D mission beacons, police, vehicles, and player chevron.
 */
export function MinimapCanvas({
  playerX,
  playerZ,
  playerYaw,
  entities,
  buildings,
  district,
  onExpand3DMap,
}: MinimapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 148;
    const cx = size / 2;
    const cy = size * 0.56;
    const scale = 0.62;
    const tilt = 0.62; // Vertical squash for crisp 3D isometric angle
    const heightScale = 0.34;

    // Rotate map gently with player heading so forward is always UP in 3D view
    const mapAngle = playerYaw - Math.PI;
    const cosA = Math.cos(mapAngle);
    const sinA = Math.sin(mapAngle);

    const project = (wx: number, wy: number, wz: number) => {
      const dx = wx - playerX;
      const dz = wz - playerZ;
      const rx = dx * cosA - dz * sinA;
      const rz = dx * sinA + dz * cosA;
      return {
        x: cx + rx * scale,
        y: cy + rz * scale * tilt - wy * heightScale,
        depth: rz,
      };
    };

    ctx.clearRect(0, 0, size, size);

    // Deep slate gradient horizon backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, size);
    bgGrad.addColorStop(0, '#09111f');
    bgGrad.addColorStop(1, '#111c30');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Draw Ocean Bay polygon on East (x = 142..340)
    const bayPts = [
      project(142, 0, -220),
      project(340, 0, -220),
      project(340, 0, 220),
      project(142, 0, 220),
    ];
    ctx.fillStyle = 'rgba(12, 74, 110, 0.72)';
    ctx.beginPath();
    ctx.moveTo(bayPts[0].x, bayPts[0].y);
    for (let i = 1; i < bayPts.length; i++) ctx.lineTo(bayPts[i].x, bayPts[i].y);
    ctx.closePath();
    ctx.fill();

    // Draw 3D-projected Road Grid Avenues
    ctx.lineCap = 'round';
    for (const r of ROAD_COORDS) {
      const a1 = project(r, 0, -155);
      const a2 = project(r, 0, 155);
      ctx.strokeStyle = '#253247';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      const b1 = project(-155, 0, r);
      const b2 = project(155, 0, r);
      ctx.strokeStyle = '#253247';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }

    // Painter's-algorithm sorted 3D Extruded Skyscrapers within radar range
    const visibleBuildings: Array<{ b: BuildingColliderBox; depth: number }> = [];
    for (const b of buildings) {
      const bx = (b.minX + b.maxX) * 0.5;
      const bz = (b.minZ + b.maxZ) * 0.5;
      if (Math.hypot(bx - playerX, bz - playerZ) > 150) continue;
      const p = project(bx, 0, bz);
      visibleBuildings.push({ b, depth: p.depth });
    }
    visibleBuildings.sort((a, b) => a.depth - b.depth);

    for (const { b } of visibleBuildings) {
      const h = Math.min(48, b.height);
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

      // Draw front-facing side walls
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const avgDepth = (base[i].depth + base[j].depth) * 0.5;
        if (avgDepth < -140) continue;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 48, 74, 0.88)' : 'rgba(20, 34, 56, 0.92)';
        ctx.beginPath();
        ctx.moveTo(base[i].x, base[i].y);
        ctx.lineTo(base[j].x, base[j].y);
        ctx.lineTo(top[j].x, top[j].y);
        ctx.lineTo(top[i].x, top[i].y);
        ctx.closePath();
        ctx.fill();
      }

      // Roof polygon with subtle cyan architectural edge
      ctx.fillStyle = h > 34 ? 'rgba(56, 189, 248, 0.34)' : 'rgba(71, 98, 134, 0.72)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.52)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      ctx.lineTo(top[1].x, top[1].y);
      ctx.lineTo(top[2].x, top[2].y);
      ctx.lineTo(top[3].x, top[3].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Entities & Floating 3D Mission Beam
    for (const e of entities) {
      const pBase = project(e.x, 0, e.z);
      if (e.kind === 'mission') {
        const dx = pBase.x - cx;
        const dy = pBase.y - cy;
        const dist = Math.hypot(dx, dy);
        let mx = pBase.x;
        let my = pBase.y;
        if (dist > size * 0.44) {
          mx = cx + (dx / dist) * (size * 0.44);
          my = cy + (dy / dist) * (size * 0.44);
        }
        // Vertical glowing holographic pillar on 3D minimap
        const grad = ctx.createLinearGradient(mx, my - 24, mx, my);
        grad.addColorStop(0, 'rgba(34, 211, 238, 0)');
        grad.addColorStop(1, 'rgba(34, 211, 238, 0.9)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx, my - 24);
        ctx.stroke();

        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(mx, my, 4, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (pBase.x < -4 || pBase.x > size + 4 || pBase.y < -4 || pBase.y > size + 4) continue;

      if (e.kind === 'ramp') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(pBase.x - 2.5, pBase.y - 2.5, 5, 5);
      } else if (e.kind === 'vehicle') {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(pBase.x, pBase.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'drone') {
        const pAir = project(e.x, 12, e.z);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(pAir.x, pAir.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'police') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(pBase.x, pBase.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Center 3D Player Arrow (always points forward/up in rotating 3D radar)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }, [playerX, playerZ, playerYaw, entities, buildings]);

  return (
    <button
      type="button"
      onClick={onExpand3DMap}
      aria-label="Open interactive 3D city map"
      className="text-left bg-[#0b101c]/90 hover:border-cyan-400/60 border border-white/15 rounded-lg p-1.5 shadow-lg w-[112px] sm:w-[152px] transition-colors"
    >
      <div className="relative overflow-hidden rounded border border-cyan-400/20">
        <canvas
          ref={canvasRef}
          width={148}
          height={148}
          className="block w-[98px] h-[98px] sm:w-[138px] sm:h-[138px]"
        />
        <div className="absolute top-1 left-1 text-[9px] font-display font-semibold text-cyan-300 bg-[#0b101c]/85 px-1.5 py-0.5 rounded leading-none">
          3D MAP
        </div>
        <div className="absolute top-1 right-1 bg-[#0b101c]/85 p-1 rounded text-slate-300">
          <Maximize2 className="w-2.5 h-2.5" />
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-300">
        <span className="truncate font-medium text-slate-100">{district}</span>
      </div>
    </button>
  );
}
