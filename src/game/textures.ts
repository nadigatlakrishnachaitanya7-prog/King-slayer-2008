import * as THREE from 'three';

export interface ProceduralTextureLibrary {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  facadeMaps: THREE.CanvasTexture[];
  facadeEmissiveMaps: THREE.CanvasTexture[];
  rampHazardMap: THREE.CanvasTexture;
  crateMap: THREE.CanvasTexture;
  barrelMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureLibrary {
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // 1. Futuristic Asphalt Road Texture (clean dark aggregate + glowing amber/cyan lane dashes)
  const [asphaltCanvas, aCtx] = makeCanvas(512, 512);
  aCtx.fillStyle = '#1b2029';
  aCtx.fillRect(0, 0, 512, 512);
  // Subtle micro-aggregate noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 22 + Math.floor(Math.random() * 24);
    aCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Tire wear tracks
  aCtx.fillStyle = 'rgba(10, 13, 18, 0.35)';
  aCtx.fillRect(92, 0, 54, 512);
  aCtx.fillRect(366, 0, 54, 512);
  // Edge lines (sleek cyan-tinted reflector stripe)
  aCtx.fillStyle = '#38bdf8';
  aCtx.fillRect(14, 0, 6, 512);
  aCtx.fillRect(492, 0, 6, 512);
  // Center double amber dashes
  aCtx.fillStyle = '#f59e0b';
  for (let y = 16; y < 512; y += 96) {
    aCtx.fillRect(247, y, 6, 52);
    aCtx.fillRect(259, y, 6, 52);
  }
  const asphaltMap = track(configureTexture(asphaltCanvas, maxAnisotropy, true, 1, 1));

  // Asphalt roughness (subtle wet sheen patches)
  const [roughCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#b0b0b0';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const gx = Math.random() * 256;
    const gy = Math.random() * 256;
    const rad = 20 + Math.random() * 50;
    const grad = rCtx.createRadialGradient(gx, gy, 2, gx, gy, rad);
    grad.addColorStop(0, 'rgba(40,40,40,0.65)');
    grad.addColorStop(1, 'rgba(176,176,176,0)');
    rCtx.fillStyle = grad;
    rCtx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
  }
  const asphaltRoughness = track(configureTexture(roughCanvas, maxAnisotropy, false, 1, 1));

  // 2. Architectural Sidewalk / Plaza Paving
  const [sideCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#363f4d';
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.strokeStyle = '#252c37';
  sCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    sCtx.beginPath();
    sCtx.moveTo(i, 0);
    sCtx.lineTo(i, 256);
    sCtx.stroke();
    sCtx.beginPath();
    sCtx.moveTo(0, i);
    sCtx.lineTo(256, i);
    sCtx.stroke();
  }
  for (let i = 0; i < 1800; i++) {
    const shade = 48 + Math.floor(Math.random() * 20);
    sCtx.fillStyle = `rgba(${shade},${shade + 6},${shade + 14},0.4)`;
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sidewalkMap = track(configureTexture(sideCanvas, maxAnisotropy, true, 1, 1));

  // 3. Skyscraper Facades (4 architectural styles: titanium glass, sunlit coral-gold, sleek obsidian, coastal ivory)
  const facadeThemes = [
    { wall: '#1e2837', mullion: '#0f1622', warm: '#ffd28c', cool: '#67e8f9', accent: '#38bdf8' },
    { wall: '#2c3545', mullion: '#19202b', warm: '#fde68a', cool: '#93c5fd', accent: '#f59e0b' },
    { wall: '#242938', mullion: '#141824', warm: '#fdba74', cool: '#a5f3fc', accent: '#fb7185' },
    { wall: '#384152', mullion: '#222834', warm: '#fef08a', cool: '#bae6fd', accent: '#34d399' },
  ];

  const facadeMaps: THREE.CanvasTexture[] = [];
  const facadeEmissiveMaps: THREE.CanvasTexture[] = [];

  facadeThemes.forEach((theme, idx) => {
    const [fCanvas, fCtx] = makeCanvas(256, 512);
    const [eCanvas, eCtx] = makeCanvas(256, 512);

    fCtx.fillStyle = theme.wall;
    fCtx.fillRect(0, 0, 256, 512);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 512);

    const cols = idx % 2 === 0 ? 8 : 6;
    const rows = 16;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Architectural floor spandrel
      fCtx.fillStyle = theme.mullion;
      fCtx.fillRect(0, r * cellH, 256, 6);

      // Subtle glowing cornice band every 6 floors
      if (r % 6 === 0 && r > 0) {
        fCtx.fillStyle = theme.accent;
        fCtx.fillRect(0, r * cellH + 1, 256, 3);
        eCtx.fillStyle = theme.accent;
        eCtx.fillRect(0, r * cellH + 1, 256, 3);
      }

      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 4;
        const wy = r * cellH + 8;
        const ww = cellW - 8;
        const wh = cellH - 11;

        const seed = Math.sin((r + 1) * 19.3 + (c + 1) * 41.7 + idx * 7.1) * 43758.5453;
        const frac = seed - Math.floor(seed);

        if (frac > 0.56) {
          const litColor = frac > 0.8 ? theme.cool : theme.warm;
          fCtx.fillStyle = litColor;
          fCtx.fillRect(wx, wy, ww, wh);
          // Interior blind gradient
          fCtx.fillStyle = 'rgba(15, 23, 42, 0.28)';
          fCtx.fillRect(wx, wy, ww, wh * 0.35);

          eCtx.fillStyle = litColor;
          eCtx.fillRect(wx, wy + wh * 0.2, ww, wh * 0.8);
        } else {
          // Dark reflective window glass
          fCtx.fillStyle = '#0f1724';
          fCtx.fillRect(wx, wy, ww, wh);
          fCtx.fillStyle = 'rgba(148, 197, 255, 0.14)';
          fCtx.fillRect(wx, wy, ww, wh * 0.45);
        }
      }
    }

    facadeMaps.push(track(configureTexture(fCanvas, maxAnisotropy, true, 1, 1)));
    facadeEmissiveMaps.push(track(configureTexture(eCanvas, maxAnisotropy, true, 1, 1)));
  });

  // 4. Stunt Ramp Hazard Chevron Texture
  const [rampCanvas, rmCtx] = makeCanvas(256, 256);
  rmCtx.fillStyle = '#1f2937';
  rmCtx.fillRect(0, 0, 256, 256);
  rmCtx.fillStyle = '#f59e0b';
  for (let y = 0; y < 256; y += 64) {
    rmCtx.beginPath();
    rmCtx.moveTo(20, y + 48);
    rmCtx.lineTo(128, y + 12);
    rmCtx.lineTo(236, y + 48);
    rmCtx.lineTo(236, y + 60);
    rmCtx.lineTo(128, y + 24);
    rmCtx.lineTo(20, y + 60);
    rmCtx.closePath();
    rmCtx.fill();
  }
  rmCtx.fillStyle = '#06b6d4';
  rmCtx.fillRect(0, 0, 12, 256);
  rmCtx.fillRect(244, 0, 12, 256);
  const rampHazardMap = track(configureTexture(rampCanvas, maxAnisotropy, true, 1, 2));

  // 5. Industrial Cargo Crate Texture
  const [crateCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#334155';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = '#1e293b';
  cCtx.lineWidth = 14;
  cCtx.strokeRect(7, 7, 242, 242);
  cCtx.strokeStyle = '#64748b';
  cCtx.lineWidth = 4;
  cCtx.beginPath();
  cCtx.moveTo(20, 20);
  cCtx.lineTo(236, 236);
  cCtx.moveTo(236, 20);
  cCtx.lineTo(20, 236);
  cCtx.stroke();
  cCtx.fillStyle = '#f59e0b';
  cCtx.fillRect(24, 114, 208, 28);
  cCtx.fillStyle = '#0f172a';
  cCtx.font = 'bold 18px sans-serif';
  cCtx.textAlign = 'center';
  cCtx.fillText('SOLARA CARGO', 128, 134);
  const crateMap = track(configureTexture(crateCanvas, maxAnisotropy, true, 1, 1));

  // 6. Explosive Energy Barrel Texture
  const [barrelCanvas, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#b91c1c';
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#1e293b';
  bCtx.fillRect(0, 0, 256, 28);
  bCtx.fillRect(0, 228, 256, 28);
  bCtx.fillStyle = '#fbbf24';
  bCtx.fillRect(0, 96, 256, 64);
  bCtx.fillStyle = '#111827';
  for (let x = -32; x < 288; x += 48) {
    bCtx.beginPath();
    bCtx.moveTo(x, 96);
    bCtx.lineTo(x + 22, 96);
    bCtx.lineTo(x + 6, 160);
    bCtx.lineTo(x - 16, 160);
    bCtx.closePath();
    bCtx.fill();
  }
  const barrelMap = track(configureTexture(barrelCanvas, maxAnisotropy, true, 1, 1));

  // 7. Soft Radial Contact Shadow Texture
  const [shadowCanvas, shCtx] = makeCanvas(128, 128);
  const sGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(4, 8, 16, 0.78)');
  sGrad.addColorStop(0.6, 'rgba(4, 8, 16, 0.36)');
  sGrad.addColorStop(1, 'rgba(4, 8, 16, 0)');
  shCtx.fillStyle = sGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = track(configureTexture(shadowCanvas, maxAnisotropy, true, 1, 1));
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Ocean Water Ripple Bump/Roughness Pattern
  const [waterCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#8080ff';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 16) {
      const wave = Math.sin(x * 0.08 + y * 0.12) * 35;
      const r = Math.min(255, Math.max(0, 128 + wave));
      const g = Math.min(255, Math.max(0, 128 - wave * 0.6));
      wCtx.fillStyle = `rgb(${Math.floor(r)},${Math.floor(g)},245)`;
      wCtx.fillRect(x, y, 16, 8);
    }
  }
  const waterNormalMap = track(configureTexture(waterCanvas, maxAnisotropy, false, 18, 18));

  return {
    asphaltMap,
    asphaltRoughness,
    sidewalkMap,
    facadeMaps,
    facadeEmissiveMaps,
    rampHazardMap,
    crateMap,
    barrelMap,
    contactShadowMap,
    waterNormalMap,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
