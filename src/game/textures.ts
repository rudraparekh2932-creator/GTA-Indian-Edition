import * as THREE from 'three';
import { CityId } from './types';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.DataTexture;
  asphaltRoughness: THREE.CanvasTexture;
  paver: THREE.CanvasTexture;
  paverNormal: THREE.DataTexture;
  seaWater: THREE.CanvasTexture;
  riverWater: THREE.CanvasTexture;
  waterNormal: THREE.DataTexture;
  skyDome: THREE.CanvasTexture;
  skyClear: THREE.CanvasTexture;
  skyMonsoon: THREE.CanvasTexture;
  skyNight: THREE.CanvasTexture;
  lampGlow: THREE.CanvasTexture;
  headlightPool: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  hornOkPlease: THREE.CanvasTexture;
  taxiSign: THREE.CanvasTexture;
  policeSign: THREE.CanvasTexture;
  facadeWarm: THREE.CanvasTexture;
  facadeMint: THREE.CanvasTexture;
  facadeSand: THREE.CanvasTexture;
  facadeTerracotta: THREE.CanvasTexture;
  facadeDelhiSandstone: THREE.CanvasTexture;
  facadeDelhiCream: THREE.CanvasTexture;
  facadeAmdOchre: THREE.CanvasTexture;
  facadeKochiLime: THREE.CanvasTexture;
  facadeKochiLaterite: THREE.CanvasTexture;
  facadeNormal: THREE.DataTexture;
  skylineLit: THREE.CanvasTexture;
  shopSigns: THREE.CanvasTexture[];
  delhiShopSigns: THREE.CanvasTexture[];
  ahmedabadShopSigns: THREE.CanvasTexture[];
  kochiShopSigns: THREE.CanvasTexture[];
  runwayMarkings: THREE.CanvasTexture;
  airportSigns: Record<CityId, THREE.CanvasTexture>;
  garageSign: THREE.CanvasTexture;
  gunShopSign: THREE.CanvasTexture;
  dispose: () => void;
}

export function drawLicensePlateToCanvas(
  canvas: HTMLCanvasElement,
  plateText: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Commercial Indian HSRP yellow plate background with subtle metallic bevel
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fef08a');
  bg.addColorStop(0.5, '#facc15');
  bg.addColorStop(1, '#eab308');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Outer black border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(3, Math.round(h * 0.055));
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Left IND blue holographic strip
  const barW = Math.round(w * 0.145);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(5, 5, barW, h - 10);

  // Ashoka Chakra hologram circle
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(5 + barW * 0.5, h * 0.34, Math.max(4, h * 0.11), 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(h * 0.22)}px "Chakra Petch", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IND', 5 + barW * 0.5, h * 0.74);

  // Crisp registration string
  const textAreaX = 5 + barW + (w - barW - 10) * 0.5;
  const display = (plateText || 'MH-01-AB-1234').toUpperCase();
  const fontSize = display.length > 11 ? Math.round(h * 0.44) : Math.round(h * 0.5);
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 ${fontSize}px "JetBrains Mono", "Chakra Petch", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display, textAreaX, h * 0.53, w - barW - 22);
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function heightToNormalDataTexture(
  size: number,
  heightFn: (x: number, y: number) => number,
  strength: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightFn(x, y);
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size;
      const xr = (x + 1) % size;
      const yu = (y - 1 + size) % size;
      const yd = (y + 1) % size;
      const dx = (heights[y * size + xr] - heights[y * size + xl]) * strength;
      const dy = (heights[yd * size + x] - heights[yu * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const nx = (-dx / len) * 0.5 + 0.5;
      const ny = (-dy / len) * 0.5 + 0.5;
      const nz = (1 / len) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(nx * 255);
      data[idx + 1] = Math.round(ny * 255);
      data[idx + 2] = Math.round(nz * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createFacadeTexture(
  baseHex: string,
  trimHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sunlit plaster & concrete panel seams
  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 128) {
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, 0, 2, 512);
  }

  // Realistic sun-baked plaster grain & subtle stucco variation
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255,250,240,0.055)'
        : i % 2 === 0
          ? 'rgba(120,95,70,0.04)'
          : 'rgba(20,16,12,0.03)';
    ctx.fillRect((i * 131) % 512, (i * 211) % 512, 2, 4 + (i % 6));
  }

  // Crisp cornice underside shadow & sunlit ledge bounce
  for (let band = 0; band < 4; band++) {
    const by = band * 128;
    const grime = ctx.createLinearGradient(0, by, 0, by + 128);
    grime.addColorStop(0, 'rgba(24,18,14,0.16)');
    grime.addColorStop(0.18, 'rgba(0,0,0,0.0)');
    grime.addColorStop(0.86, 'rgba(255,248,236,0.06)');
    grime.addColorStop(1, 'rgba(24,18,14,0.14)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, by, 512, 128);
  }

  // Sun-kissed stone cornice bands
  ctx.fillStyle = trimHex;
  for (let y = 0; y <= 512; y += 128) {
    ctx.fillRect(0, Math.max(0, y - 6), 512, 14);
    ctx.fillStyle = 'rgba(255,250,240,0.22)';
    ctx.fillRect(0, Math.max(0, y - 6), 512, 3);
    ctx.fillStyle = trimHex;
  }

  // Recessed Indian heritage & apartment windows with sunlit sky reflections
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 26 + col * 122;
      const wy = 24 + row * 128;
      // Outer stone architrave & shadow reveal
      ctx.fillStyle = 'rgba(28,22,18,0.22)';
      ctx.fillRect(wx - 7, wy - 7, 82, 92);
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx - 5, wy - 5, 76, 86);
      // Shaded interior glass backing
      ctx.fillStyle = '#182230';
      ctx.fillRect(wx + 2, wy + 2, 62, 72);

      const litSeed = (row * 7 + col * 13) % 5;
      if (litSeed === 0 || litSeed === 2) {
        const winGlow = ctx.createLinearGradient(wx, wy, wx, wy + 72);
        winGlow.addColorStop(0, litSeed === 0 ? 'rgba(251, 191, 36, 0.45)' : 'rgba(226, 172, 110, 0.34)');
        winGlow.addColorStop(0.6, 'rgba(130, 88, 56, 0.2)');
        winGlow.addColorStop(1, 'rgba(40, 32, 26, 0.16)');
        ctx.fillStyle = winGlow;
        ctx.fillRect(wx + 4, wy + 4, 58, 68);

        // Partial Venetian blinds silhouette
        ctx.fillStyle = 'rgba(20, 22, 28, 0.42)';
        for (let b = 0; b < 5; b++) {
          ctx.fillRect(wx + 4, wy + 4 + b * 6, 58, 2);
        }
      } else {
        // Crisp sunlit azure sky reflection on glass
        const glassRef = ctx.createLinearGradient(wx, wy, wx + 62, wy + 64);
        glassRef.addColorStop(0, 'rgba(186, 230, 253, 0.44)');
        glassRef.addColorStop(0.5, 'rgba(125, 211, 252, 0.22)');
        glassRef.addColorStop(1, 'rgba(30, 41, 59, 0.08)');
        ctx.fillStyle = glassRef;
        ctx.fillRect(wx + 4, wy + 4, 58, 68);
      }

      // Mullion crossbars & sunlit sill
      ctx.fillStyle = 'rgba(38, 32, 28, 0.85)';
      ctx.fillRect(wx + 31, wy + 2, 3, 72);
      ctx.fillRect(wx + 2, wy + 34, 62, 3);
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx - 8, wy - 9, 82, 8);
      ctx.fillRect(wx - 8, wy + 74, 82, 7);
    }
  }

  return finalizeColorTexture(canvas, maxAniso, 1, 2);
}

function createSkylineLitTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 12; y < 500; y += 14) {
    for (let x = 8; x < 246; x += 12) {
      const h = (x * 31 + y * 17) % 19;
      if (h < 4) {
        ctx.fillStyle = h === 0 ? 'rgba(251, 191, 36, 0.72)' : 'rgba(217, 152, 72, 0.45)';
      } else if (h === 5) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      } else {
        ctx.fillStyle = 'rgba(10, 12, 16, 0.65)';
      }
      ctx.fillRect(x, y, 7, 8);
    }
  }
  return finalizeColorTexture(canvas, maxAniso, 1, 1);
}

function createShopSign(
  bgHex: string,
  accentHex: string,
  title: string,
  subtitle: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  // Subtle grime & frame wear
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.25)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 42px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 52);
  ctx.fillStyle = '#e7e5e4';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 94);
  return finalizeColorTexture(canvas, maxAniso);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const all: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    all.push(t);
    return t;
  };

  // 1. 512x512 Sun-Warmed Indian Urban Asphalt + Aggregate + Subtle Puddles
  const [aCan, aCtx] = makeCanvas(512, 512);
  aCtx.fillStyle = '#45474b';
  aCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const shade = 54 + ((i * 37) % 34);
    aCtx.fillStyle = `rgb(${shade + 4},${shade + 2},${shade - 2})`;
    aCtx.fillRect((i * 197) % 512, (i * 109) % 512, 2, 2);
  }
  // Tire-worn slightly darker wheel paths
  aCtx.fillStyle = 'rgba(26, 28, 32, 0.28)';
  aCtx.fillRect(80, 0, 74, 512);
  aCtx.fillRect(354, 0, 74, 512);

  // Tar repair cracks
  aCtx.strokeStyle = 'rgba(20, 21, 24, 0.48)';
  aCtx.lineWidth = 2;
  for (let c = 0; c < 6; c++) {
    aCtx.beginPath();
    let cx = (c * 97) % 512;
    let cy = (c * 149) % 512;
    aCtx.moveTo(cx, cy);
    for (let s = 0; s < 7; s++) {
      cx += ((c + s) % 2 === 0 ? 18 : -14);
      cy += 22;
      aCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
  }

  // Subtle curb water puddles
  const puddles: [number, number, number][] = [
    [110, 120, 72],
    [390, 210, 80],
    [240, 390, 88],
    [88, 420, 58],
    [430, 72, 60],
  ];
  for (const [px, py, pr] of puddles) {
    const g = aCtx.createRadialGradient(px, py, 8, px, py, pr);
    g.addColorStop(0, 'rgba(34, 38, 44, 0.45)');
    g.addColorStop(0.7, 'rgba(48, 52, 58, 0.22)');
    g.addColorStop(1, 'rgba(48, 52, 58, 0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  const asphalt = track(finalizeColorTexture(aCan, maxAniso, 24, 20));

  const [rCan, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#cfcfcf'; // natural dry sunlit tarmac
  rCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#929292'; // subtle tire sheen tracks
  rCtx.fillRect(80, 0, 74, 512);
  rCtx.fillRect(354, 0, 74, 512);
  for (const [px, py, pr] of puddles) {
    const g = rCtx.createRadialGradient(px, py, 10, px, py, pr);
    g.addColorStop(0, '#080808');
    g.addColorStop(0.68, '#282828');
    g.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rCtx.fillStyle = g;
    rCtx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  const asphaltRoughness = track(finalizeLinearTexture(rCan, maxAniso, 24, 20));

  const asphaltNormal = track(
    heightToNormalDataTexture(
      256,
      (x, y) => ((Math.sin(x * 0.45) * Math.cos(y * 0.52) + ((x * 43 + y * 97) % 19) / 19) * 0.5),
      2.6,
      24,
      20,
    ),
  );

  // 2. 512x512 Sunlit Indian Sandstone & Concrete Ghat Pavers
  const [pCan, pCtx] = makeCanvas(512, 512);
  pCtx.fillStyle = '#a89c8a';
  pCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const alt = ((x + y) / 64) % 2 === 0;
      pCtx.fillStyle = alt ? '#cec2ae' : '#c0b39e';
      pCtx.fillRect(x + 3, y + 3, 58, 58);
      pCtx.fillStyle = 'rgba(255,250,242,0.16)';
      pCtx.fillRect(x + 3, y + 3, 58, 3);
      pCtx.fillStyle = 'rgba(60,48,36,0.12)';
      pCtx.fillRect(x + 3, y + 57, 58, 4);
    }
  }
  for (let i = 0; i < 3200; i++) {
    pCtx.fillStyle = i % 2 === 0 ? 'rgba(90,72,54,0.06)' : 'rgba(255,248,238,0.07)';
    pCtx.fillRect((i * 157) % 512, (i * 89) % 512, 2, 2);
  }
  const paver = track(finalizeColorTexture(pCan, maxAniso, 10, 10));
  const paverNormal = track(
    heightToNormalDataTexture(
      256,
      (x, y) => (x % 32 < 3 || y % 32 < 3 ? 0.0 : 0.92 + ((x * 11 + y * 23) % 7) * 0.01),
      2.1,
      10,
      10,
    ),
  );

  // 3. Sunlit Coastal Sea Water (Warm Shimmer & Clear Sky Reflections)
  const [wCan, wCtx] = makeCanvas(256, 256);
  const wGrad = wCtx.createLinearGradient(0, 0, 256, 256);
  wGrad.addColorStop(0, '#1e5e6e');
  wGrad.addColorStop(0.5, '#2b7b8c');
  wGrad.addColorStop(1, '#194d5c');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 256, 256);
  wCtx.strokeStyle = 'rgba(255, 244, 214, 0.28)';
  wCtx.lineWidth = 2;
  for (let i = 0; i < 38; i++) {
    wCtx.beginPath();
    const yy = (i * 23) % 256;
    const xx = (i * 67) % 200;
    wCtx.moveTo(xx, yy);
    wCtx.quadraticCurveTo(xx + 24, yy - 6, xx + 48, yy);
    wCtx.stroke();
  }
  const seaWater = track(finalizeColorTexture(wCan, maxAniso, 20, 12));

  // 3b. Sunlit River Water (Yamuna / Sabarmati)
  const [rwCan, rwCtx] = makeCanvas(256, 256);
  const rwGrad = rwCtx.createLinearGradient(0, 0, 256, 256);
  rwGrad.addColorStop(0, '#2a5f58');
  rwGrad.addColorStop(0.5, '#3b776c');
  rwGrad.addColorStop(1, '#234e48');
  rwCtx.fillStyle = rwGrad;
  rwCtx.fillRect(0, 0, 256, 256);
  rwCtx.strokeStyle = 'rgba(255, 240, 208, 0.24)';
  rwCtx.lineWidth = 1.6;
  for (let i = 0; i < 28; i++) {
    rwCtx.beginPath();
    const yy = (i * 29) % 256;
    const xx = (i * 53) % 200;
    rwCtx.moveTo(xx, yy);
    rwCtx.quadraticCurveTo(xx + 26, yy - 4, xx + 52, yy);
    rwCtx.stroke();
  }
  const riverWater = track(finalizeColorTexture(rwCan, maxAniso, 18, 10));

  const waterNormal = track(
    heightToNormalDataTexture(
      256,
      (x, y) => {
        const u = (x / 256) * Math.PI * 2;
        const v = (y / 256) * Math.PI * 2;
        return (
          0.5 +
          0.22 * Math.sin(u * 3 + v * 2) +
          0.16 * Math.cos(u * 5 - v * 4) +
          0.12 * Math.sin(u * 9 + v * 7) +
          0.08 * Math.cos(u * 13 - v * 11)
        );
      },
      2.4,
      24,
      14,
    ),
  );

  // 4. GTA IV Dramatic Storm-Cloud-Breaking-Into-Burnt-Amber Sky Dome
  const [skyCan, skyCtx] = makeCanvas(1024, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#0e141f');
  skyGrad.addColorStop(0.28, '#232936');
  skyGrad.addColorStop(0.48, '#4c433e');
  skyGrad.addColorStop(0.63, '#9a5f36');
  skyGrad.addColorStop(0.76, '#6e4e3d');
  skyGrad.addColorStop(1.0, '#46413e');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Warm sunset break halo
  const sunGlow = skyCtx.createRadialGradient(740, 310, 12, 740, 310, 230);
  sunGlow.addColorStop(0, 'rgba(255, 224, 170, 0.65)');
  sunGlow.addColorStop(0.35, 'rgba(235, 145, 72, 0.28)');
  sunGlow.addColorStop(1, 'rgba(235, 145, 72, 0)');
  skyCtx.fillStyle = sunGlow;
  skyCtx.fillRect(480, 70, 520, 440);

  // Layered cloud streaks
  for (let i = 0; i < 42; i++) {
    const cx = (i * 137) % 1024;
    const cy = 120 + ((i * 31) % 190);
    const cg = skyCtx.createRadialGradient(cx, cy, 8, cx, cy, 110);
    cg.addColorStop(0, i % 3 === 0 ? 'rgba(22, 26, 36, 0.34)' : 'rgba(218, 176, 134, 0.14)');
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    skyCtx.fillStyle = cg;
    skyCtx.fillRect(cx - 120, cy - 32, 240, 64);
  }
  const skyDome = track(finalizeColorTexture(skyCan, maxAniso));

  // 4b. Bright Sunlit Tropical Indian Afternoon Sky (Photorealistic Clear Sky + Wispy Clouds)
  const [scCan, scCtx] = makeCanvas(1024, 512);
  const scGrad = scCtx.createLinearGradient(0, 0, 0, 512);
  scGrad.addColorStop(0, '#2c6fc9');
  scGrad.addColorStop(0.28, '#5a9ce6');
  scGrad.addColorStop(0.52, '#9bc9f5');
  scGrad.addColorStop(0.7, '#cfe4f7');
  scGrad.addColorStop(0.84, '#eee4d6');
  scGrad.addColorStop(1.0, '#ddd0be');
  scCtx.fillStyle = scGrad;
  scCtx.fillRect(0, 0, 1024, 512);

  // Soft sunlit cumulus clouds along mid-sky
  for (let i = 0; i < 28; i++) {
    const cx = (i * 163) % 1024;
    const cy = 155 + ((i * 29) % 120);
    const cg = scCtx.createRadialGradient(cx, cy, 10, cx, cy, 105);
    cg.addColorStop(0, 'rgba(255, 253, 248, 0.42)');
    cg.addColorStop(0.55, 'rgba(255, 252, 245, 0.16)');
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    scCtx.fillStyle = cg;
    scCtx.fillRect(cx - 115, cy - 34, 230, 68);
  }

  const clearSun = scCtx.createRadialGradient(760, 225, 10, 760, 225, 195);
  clearSun.addColorStop(0, 'rgba(255, 252, 236, 0.92)');
  clearSun.addColorStop(0.32, 'rgba(254, 242, 202, 0.34)');
  clearSun.addColorStop(1, 'rgba(254, 242, 202, 0)');
  scCtx.fillStyle = clearSun;
  scCtx.fillRect(540, 20, 440, 400);
  const skyClear = track(finalizeColorTexture(scCan, maxAniso));

  // 4c. Heavy Monsoon Storm Sky
  const [smCan, smCtx] = makeCanvas(512, 256);
  const smGrad = smCtx.createLinearGradient(0, 0, 0, 256);
  smGrad.addColorStop(0, '#0f141c');
  smGrad.addColorStop(0.35, '#1e242e');
  smGrad.addColorStop(0.65, '#323a46');
  smGrad.addColorStop(1.0, '#262d36');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 32; i++) {
    const cx = (i * 83) % 512;
    const cy = 50 + ((i * 29) % 120);
    const cg = smCtx.createRadialGradient(cx, cy, 4, cx, cy, 68);
    cg.addColorStop(0, i % 2 === 0 ? 'rgba(12, 16, 22, 0.55)' : 'rgba(100, 116, 139, 0.16)');
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    smCtx.fillStyle = cg;
    smCtx.fillRect(cx - 72, cy - 22, 144, 44);
  }
  const skyMonsoon = track(finalizeColorTexture(smCan, maxAniso));

  // 4d. Foggy Mumbai Midnight Sky
  const [snCan, snCtx] = makeCanvas(512, 256);
  const snGrad = snCtx.createLinearGradient(0, 0, 0, 256);
  snGrad.addColorStop(0, '#04070e');
  snGrad.addColorStop(0.45, '#09101d');
  snGrad.addColorStop(0.75, '#131d2e');
  snGrad.addColorStop(1.0, '#0c111a');
  snCtx.fillStyle = snGrad;
  snCtx.fillRect(0, 0, 512, 256);
  snCtx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  for (let i = 0; i < 65; i++) {
    snCtx.fillRect((i * 173) % 512, (i * 47) % 118, 1.5, 1.5);
  }
  const skyNight = track(finalizeColorTexture(snCan, maxAniso));

  // 5. Warm Sodium Streetlamp Pool & Headlight Pool
  const [lgCan, lgCtx] = makeCanvas(128, 128);
  const lgGrad = lgCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  lgGrad.addColorStop(0, 'rgba(251, 191, 36, 0.68)');
  lgGrad.addColorStop(0.45, 'rgba(217, 119, 6, 0.28)');
  lgGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
  lgCtx.fillStyle = lgGrad;
  lgCtx.fillRect(0, 0, 128, 128);
  const lampGlow = track(finalizeColorTexture(lgCan, maxAniso));

  const [hlCan, hlCtx] = makeCanvas(128, 128);
  const hlGrad = hlCtx.createLinearGradient(64, 124, 64, 6);
  hlGrad.addColorStop(0, 'rgba(254, 249, 195, 0.78)');
  hlGrad.addColorStop(0.45, 'rgba(254, 240, 138, 0.3)');
  hlGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  hlCtx.fillStyle = hlGrad;
  hlCtx.beginPath();
  hlCtx.moveTo(46, 124);
  hlCtx.lineTo(82, 124);
  hlCtx.lineTo(124, 6);
  hlCtx.lineTo(4, 6);
  hlCtx.closePath();
  hlCtx.fill();
  const headlightPool = track(finalizeColorTexture(hlCan, maxAniso));

  // 6. Contact Shadow
  const [sCan, sCtx] = makeCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.88)');
  sGrad.addColorStop(0.58, 'rgba(0,0,0,0.42)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeColorTexture(sCan, maxAniso));

  // 7. Vehicle Decals
  const [hCan, hCtx] = makeCanvas(256, 128);
  hCtx.fillStyle = '#d97706';
  hCtx.fillRect(0, 0, 256, 128);
  hCtx.fillStyle = '#991b1b';
  hCtx.fillRect(8, 8, 240, 26);
  hCtx.fillStyle = '#14532d';
  hCtx.fillRect(8, 94, 240, 26);
  hCtx.fillStyle = '#ffffff';
  hCtx.font = 'bold 20px "Chakra Petch", sans-serif';
  hCtx.textAlign = 'center';
  hCtx.fillText('HORN', 128, 28);
  hCtx.fillStyle = '#111827';
  hCtx.font = 'bold 34px "Chakra Petch", sans-serif';
  hCtx.fillText('OK', 128, 72);
  hCtx.fillStyle = '#ffffff';
  hCtx.font = 'bold 19px "Chakra Petch", sans-serif';
  hCtx.fillText('PLEASE', 128, 114);
  const hornOkPlease = track(finalizeColorTexture(hCan, maxAniso));

  const [tCan, tCtx] = makeCanvas(128, 64);
  tCtx.fillStyle = '#eab308';
  tCtx.fillRect(0, 0, 128, 64);
  tCtx.strokeStyle = '#111827';
  tCtx.lineWidth = 4;
  tCtx.strokeRect(4, 4, 120, 56);
  tCtx.fillStyle = '#111827';
  tCtx.font = 'bold 32px "Chakra Petch", sans-serif';
  tCtx.textAlign = 'center';
  tCtx.textBaseline = 'middle';
  tCtx.fillText('TAXI', 64, 34);
  const taxiSign = track(finalizeColorTexture(tCan, maxAniso));

  const [polCan, polCtx] = makeCanvas(256, 64);
  polCtx.fillStyle = '#0f172a';
  polCtx.fillRect(0, 0, 256, 64);
  polCtx.fillStyle = '#eab308';
  polCtx.font = 'bold 32px "Chakra Petch", sans-serif';
  polCtx.textAlign = 'center';
  polCtx.textBaseline = 'middle';
  polCtx.fillText('INDIAN POLICE', 128, 34);
  const policeSign = track(finalizeColorTexture(polCan, maxAniso));

  // 8. 512x512 Sunlit Sandstone, Cream Plaster, Coastal Mint & Terracotta Facades
  const facadeWarm = track(createFacadeTexture('#dfd0bc', '#8b735a', maxAniso));
  const facadeMint = track(createFacadeTexture('#b7cdc5', '#5a736a', maxAniso));
  const facadeSand = track(createFacadeTexture('#d5cab8', '#7d7264', maxAniso));
  const facadeTerracotta = track(createFacadeTexture('#c87c66', '#6e3a2d', maxAniso));
  const facadeDelhiSandstone = track(createFacadeTexture('#d48263', '#7a3d2a', maxAniso));
  const facadeDelhiCream = track(createFacadeTexture('#ede1ce', '#94836d', maxAniso));
  const facadeAmdOchre = track(createFacadeTexture('#dfb880', '#876435', maxAniso));
  const facadeKochiLime = track(createFacadeTexture('#f2ede2', '#166534', maxAniso));
  const facadeKochiLaterite = track(createFacadeTexture('#c26d51', '#5c2c16', maxAniso));

  const facadeNormal = track(
    heightToNormalDataTexture(
      256,
      (x, y) => {
        const py = y % 64;
        const px = x % 64;
        if (py < 5 || py > 59) return 1.0;
        if (px > 12 && px < 50 && py > 12 && py < 50) return 0.08;
        return 0.72 + ((x * 13 + y * 7) % 5) * 0.025;
      },
      3.1,
      1,
      2,
    ),
  );

  const skylineLit = track(createSkylineLitTexture(maxAniso));

  // 9. City-Specific Shopfront Signboards
  const shopSigns = [
    track(createShopSign('#451a03', '#fbbf24', 'TEA & BUTTER BUN', 'OPEN 24 HRS · HOT SPICED TEA', maxAniso)),
    track(createShopSign('#172554', '#facc15', 'BOMBAY BAKERY', 'FRESH BREAD · CURRY PUFF · IRANI TEA', maxAniso)),
    track(createShopSign('#052e16', '#fde047', 'SHARMA DINER', 'CLAY-OVEN BREAD · DOSA · YOGURT DRINK', maxAniso)),
    track(createShopSign('#1e1b4b', '#38bdf8', 'RAJA ELECTRONICS', 'SIM CARDS · REPAIR · SPEAKERS', maxAniso)),
    track(createShopSign('#4c0519', '#fcd34d', 'FILM CITY CINEMA', 'SUPERHIT MATINEE SHOW 3 PM', maxAniso)),
  ];

  const delhiShopSigns = [
    track(createShopSign('#450a0a', '#fbbf24', "KARIM'S GRILL", 'MUTTON CURRY · KEBABS · FLATBREAD', maxAniso)),
    track(createShopSign('#7c2d12', '#fde047', 'OLD DELHI SWEETS', 'HOT SWEET COILS · CREAM PUDDING', maxAniso)),
    track(createShopSign('#1e293b', '#f8fafc', 'CONNAUGHT BOOKS', 'COFFEE · CLASSICS · STATIONERY', maxAniso)),
    track(createShopSign('#172554', '#38bdf8', 'PALIKA ELECTRONICS', 'CAR AUDIO · GADGETS · REPAIRS', maxAniso)),
    track(createShopSign('#14532d', '#fde047', 'PARATHA LANE', 'STUFFED FLATBREAD · SWEET YOGURT', maxAniso)),
  ];

  const ahmedabadShopSigns = [
    track(createShopSign('#451a03', '#fbbf24', 'MANEK SQUARE SNACKS', 'BUTTER BUN · SPICED MASH · PASTRIES', maxAniso)),
    track(createShopSign('#713f12', '#fef08a', 'AHMEDABAD SNACKS', 'CRISPY CHIPS · SWEETS · SAVORY CAKES', maxAniso)),
    track(createShopSign('#4c0519', '#fcd34d', 'LAW GARDEN BAZAAR', 'FESTIVAL ATTIRE · KITES · CRAFTS', maxAniso)),
    track(createShopSign('#1e1b4b', '#38bdf8', 'CG ROAD ELECTRONICS', 'SPEAKERS · CAR STEREO · MOBILE', maxAniso)),
    track(createShopSign('#064e3b', '#fde047', 'KANKARIA ICE DISH', 'CLAY-POT ICE CREAM · SHAVED ICE · SODA', maxAniso)),
  ];

  const kochiShopSigns = [
    track(createShopSign('#064e3b', '#fde047', 'MALABAR SPICE BAZAAR', 'PEPPER · CARDAMOM · GINGER COFFEE', maxAniso)),
    track(createShopSign('#451a03', '#fbbf24', 'KAYEES BIRYANI HOUSE', 'MALABAR PAROTTA · FISH CURRY · CHAI', maxAniso)),
    track(createShopSign('#1e3a8a', '#f8fafc', 'FORT KOCHI ROASTERS', 'FILTER COFFEE · BANANA CHIPS · ART', maxAniso)),
    track(createShopSign('#7c2d12', '#fef08a', 'BACKWATER CRUISERS', 'HOUSEBOAT TOURS · FERRY TICKETS', maxAniso)),
    track(createShopSign('#134e4a', '#5eead4', 'MG ROAD ELECTRONICS', 'CAR AUDIO · REPAIRS · ACCESSORIES', maxAniso)),
  ];

  // 10. Runway Tarmac Markings & International Airport Terminal Signboards
  const [rwyCan, rwyCtx] = makeCanvas(512, 512);
  rwyCtx.fillStyle = '#181b20';
  rwyCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const shade = 20 + ((i * 29) % 22);
    rwyCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    rwyCtx.fillRect((i * 157) % 512, (i * 113) % 512, 2, 2);
  }
  // Tire touchdown rubber streaks
  rwyCtx.fillStyle = 'rgba(6, 7, 10, 0.36)';
  rwyCtx.fillRect(190, 0, 42, 512);
  rwyCtx.fillRect(280, 0, 42, 512);
  // Crisp white runway shoulder stripes
  rwyCtx.fillStyle = '#e2e8f0';
  rwyCtx.fillRect(24, 0, 14, 512);
  rwyCtx.fillRect(474, 0, 14, 512);
  // Dashed runway centerline
  for (let y = 24; y < 512; y += 128) {
    rwyCtx.fillRect(247, y, 18, 82);
  }
  const runwayMarkings = track(finalizeColorTexture(rwyCan, maxAniso, 1, 9));

  const airportSigns: Record<CityId, THREE.CanvasTexture> = {
    mumbai: track(createShopSign('#0f172a', '#38bdf8', 'BOM · MUMBAI INTL AIRPORT', 'TERMINAL 2 · DEPARTURES & ARRIVALS', maxAniso)),
    delhi: track(createShopSign('#0f172a', '#fbbf24', 'DEL · NEW DELHI INTL AIRPORT', 'TERMINAL 3 · DEPARTURES & ARRIVALS', maxAniso)),
    ahmedabad: track(createShopSign('#0f172a', '#2dd4bf', 'AMD · AHMEDABAD INTL AIRPORT', 'TERMINAL 2 · DEPARTURES & ARRIVALS', maxAniso)),
    kochi: track(createShopSign('#0f172a', '#34d399', 'COK · COCHIN INTL AIRPORT', 'TERMINAL 3 · FORT KOCHI & BACKWATERS', maxAniso)),
  };

  const garageSign = track(
    createShopSign('#0f172a', '#06e6ff', 'DESI CUSTOMS · RESPRAY', 'NEON PAINT · ALLOY RIMS · PLATES', maxAniso),
  );

  const gunShopSign = track(
    createShopSign('#181210', '#ef4444', 'DESI ARMORY · GUN SHOP', 'WEAPONS · AMMO · KEVLAR ARMOR', maxAniso),
  );

  return {
    asphalt,
    asphaltNormal,
    asphaltRoughness,
    paver,
    paverNormal,
    seaWater,
    riverWater,
    waterNormal,
    skyDome,
    skyClear,
    skyMonsoon,
    skyNight,
    lampGlow,
    headlightPool,
    contactShadow,
    hornOkPlease,
    taxiSign,
    policeSign,
    facadeWarm,
    facadeMint,
    facadeSand,
    facadeTerracotta,
    facadeDelhiSandstone,
    facadeDelhiCream,
    facadeAmdOchre,
    facadeKochiLime,
    facadeKochiLaterite,
    facadeNormal,
    skylineLit,
    shopSigns,
    delhiShopSigns,
    ahmedabadShopSigns,
    kochiShopSigns,
    runwayMarkings,
    airportSigns,
    garageSign,
    gunShopSign,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
