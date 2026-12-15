import * as THREE from 'three';

export interface ProceduralTexturePack {
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  roadMap: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  stoneWallMap: THREE.CanvasTexture;
  stoneWallBump: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileBump: THREE.CanvasTexture;
  woodPlankMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  runeCircleTex: THREE.CanvasTexture;
  softGlowTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  setAnisotropyCap: (cap: number) => void;
  dispose: () => void;
}

export interface ProceduralTextureOptions {
  resolutionScale?: number; // 0.5 = 256px for mobile low/med, 1.0 = 512px
  anisotropyCap?: number;
}

function downsampleCanvasIfNeeded(
  src: HTMLCanvasElement,
  scale: number,
): HTMLCanvasElement {
  if (scale >= 0.99 || src.width <= 128) return src;
  const targetW = Math.max(128, Math.round(src.width * scale));
  const targetH = Math.max(128, Math.round(src.height * scale));
  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, targetW, targetH);
  }
  return out;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function paintStoneNoise(ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number, count: number) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 3.5;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,248,235,0.06)' : 'rgba(8,10,16,0.12)';
    ctx.fillRect(x, y, r, r);
  }
}

export function createProceduralTexturePack(
  maxAnisotropy: number,
  options: ProceduralTextureOptions = {},
): ProceduralTexturePack {
  const rand = seededRand(42079);
  const resScale = options.resolutionScale ?? 1.0;
  const initialAniso = Math.max(1, Math.min(maxAnisotropy, options.anisotropyCap ?? 8));

  // 1. High-detail 512x512 Gothic Cobblestone Plaza (Albedo + Relief Bump)
  const cobbleCanvas = document.createElement('canvas');
  cobbleCanvas.width = 512;
  cobbleCanvas.height = 512;
  const cCtx = cobbleCanvas.getContext('2d')!;
  cCtx.fillStyle = '#181d26';
  cCtx.fillRect(0, 0, 512, 512);

  const cobbleBumpCanvas = document.createElement('canvas');
  cobbleBumpCanvas.width = 512;
  cobbleBumpCanvas.height = 512;
  const cbCtx = cobbleBumpCanvas.getContext('2d')!;
  cbCtx.fillStyle = '#181818';
  cbCtx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const cols = 8;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const jitterW = (rand() - 0.5) * 4;
      const x = c * cw + offset + 3;
      const y = r * rh + 3;
      const w = cw - 6 + jitterW;
      const h = rh - 6;

      const base = 58 + Math.floor(rand() * 28);
      const warmShift = rand() > 0.72 ? 8 : 0;
      const grad = cCtx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, `rgb(${base + 14 + warmShift}, ${base + 15 + warmShift * 0.6}, ${base + 22})`);
      grad.addColorStop(1, `rgb(${base - 4 + warmShift * 0.5}, ${base - 2}, ${base + 6})`);
      cCtx.fillStyle = grad;
      cCtx.beginPath();
      cCtx.roundRect(x, y, w, h, 5);
      cCtx.fill();

      // Top-left bevel highlight + bottom-right shadow
      cCtx.strokeStyle = 'rgba(235, 224, 200, 0.14)';
      cCtx.lineWidth = 1.5;
      cCtx.stroke();

      // Occasional subtle moss seam
      if (rand() > 0.82) {
        cCtx.fillStyle = 'rgba(46, 78, 52, 0.34)';
        cCtx.fillRect(x, y + h - 2, w * 0.6, 3);
      }

      const bVal = 165 + Math.floor(rand() * 68);
      cbCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      cbCtx.beginPath();
      cbCtx.roundRect(x, y, w, h, 5);
      cbCtx.fill();
    }
  }
  paintStoneNoise(cCtx, 512, 512, rand, 1800);

  // 2. Lush Dark-Fantasy Meadow Grass (512x512 Albedo + Bump)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.fillStyle = '#1f3122';
  gCtx.fillRect(0, 0, 512, 512);

  const grassBumpCanvas = document.createElement('canvas');
  grassBumpCanvas.width = 512;
  grassBumpCanvas.height = 512;
  const gbCtx = grassBumpCanvas.getContext('2d')!;
  gbCtx.fillStyle = '#606060';
  gbCtx.fillRect(0, 0, 512, 512);

  // Earthy organic patches
  for (let i = 0; i < 85; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rad = 16 + rand() * 34;
    const grad = gCtx.createRadialGradient(x, y, 2, x, y, rad);
    if (rand() > 0.45) {
      grad.addColorStop(0, 'rgba(46, 74, 42, 0.42)');
      grad.addColorStop(1, 'rgba(46, 74, 42, 0)');
    } else {
      grad.addColorStop(0, 'rgba(66, 56, 38, 0.3)');
      grad.addColorStop(1, 'rgba(66, 56, 38, 0)');
    }
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(x, y, rad, 0, Math.PI * 2);
    gCtx.fill();
  }

  // Dense layered grass blades
  for (let i = 0; i < 5500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 5 + rand() * 10;
    const lean = (rand() - 0.5) * 4;
    const pick = rand();
    gCtx.strokeStyle =
      pick < 0.35 ? '#2c472b' : pick < 0.7 ? '#1a2b1d' : pick < 0.94 ? '#3d5832' : '#586b3a';
    gCtx.lineWidth = 1.2 + rand() * 1.1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + lean, y - len);
    gCtx.stroke();

    const bv = 100 + Math.floor(rand() * 110);
    gbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbCtx.fillRect(x, y, 2, 5);
  }
  // Tiny twilight wildflowers
  for (let i = 0; i < 48; i++) {
    gCtx.fillStyle = rand() > 0.5 ? 'rgba(186, 230, 253, 0.55)' : 'rgba(253, 224, 71, 0.48)';
    gCtx.beginPath();
    gCtx.arc(rand() * 512, rand() * 512, 1.5 + rand() * 1.4, 0, Math.PI * 2);
    gCtx.fill();
  }

  // 3. Weathered Medieval Dirt & Flagstone Road (512x512)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.fillStyle = '#4e4437';
  rCtx.fillRect(0, 0, 512, 512);

  const roadBumpCanvas = document.createElement('canvas');
  roadBumpCanvas.width = 512;
  roadBumpCanvas.height = 512;
  const rbCtx = roadBumpCanvas.getContext('2d')!;
  rbCtx.fillStyle = '#707070';
  rbCtx.fillRect(0, 0, 512, 512);

  // Subtle wagon ruts and worn center
  const roadGrad = rCtx.createLinearGradient(0, 0, 512, 0);
  roadGrad.addColorStop(0, 'rgba(34, 48, 30, 0.65)');
  roadGrad.addColorStop(0.14, 'rgba(62, 54, 42, 0.1)');
  roadGrad.addColorStop(0.5, 'rgba(110, 96, 78, 0.25)');
  roadGrad.addColorStop(0.86, 'rgba(62, 54, 42, 0.1)');
  roadGrad.addColorStop(1, 'rgba(34, 48, 30, 0.65)');
  rCtx.fillStyle = roadGrad;
  rCtx.fillRect(0, 0, 512, 512);

  // Scattered embedded stepping stones & gravel pebbles
  for (let i = 0; i < 160; i++) {
    const sx = 44 + rand() * 424;
    const sy = rand() * 512;
    const rw = 10 + rand() * 24;
    const rh2 = 8 + rand() * 18;
    const s = 74 + Math.floor(rand() * 34);
    rCtx.fillStyle = `rgba(${s + 12}, ${s + 6}, ${s - 2}, 0.72)`;
    rCtx.beginPath();
    rCtx.ellipse(sx, sy, rw * 0.5, rh2 * 0.5, rand() * Math.PI, 0, Math.PI * 2);
    rCtx.fill();
    rbCtx.fillStyle = `rgb(${155 + (i % 70)}, ${155 + (i % 70)}, ${155 + (i % 70)})`;
    rbCtx.beginPath();
    rbCtx.ellipse(sx, sy, rw * 0.5, rh2 * 0.5, 0, 0, Math.PI * 2);
    rbCtx.fill();
  }
  paintStoneNoise(rCtx, 512, 512, rand, 1800);

  // 4. Gothic Castle Ashlar Stone Wall (512x512 Albedo + Bump)
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 512;
  wallCanvas.height = 512;
  const wCtx = wallCanvas.getContext('2d')!;
  wCtx.fillStyle = '#171b24';
  wCtx.fillRect(0, 0, 512, 512);

  const wallBumpCanvas = document.createElement('canvas');
  wallBumpCanvas.width = 512;
  wallBumpCanvas.height = 512;
  const wbCtx = wallBumpCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#151515';
  wbCtx.fillRect(0, 0, 512, 512);

  const wRows = 10;
  const wCols = 5;
  const wrh = 512 / wRows;
  const wcw = 512 / wCols;
  for (let r = 0; r < wRows; r++) {
    const off = (r % 2) * (wcw * 0.5);
    for (let c = -1; c <= wCols; c++) {
      const base = 68 + Math.floor(rand() * 30);
      const x = c * wcw + off + 3;
      const y = r * wrh + 3;
      const bw = wcw - 6;
      const bh = wrh - 6;

      const wg = wCtx.createLinearGradient(x, y, x, y + bh);
      wg.addColorStop(0, `rgb(${base + 14}, ${base + 13}, ${base + 19})`);
      wg.addColorStop(1, `rgb(${base - 6}, ${base - 6}, ${base - 1})`);
      wCtx.fillStyle = wg;
      wCtx.beginPath();
      wCtx.roundRect(x, y, bw, bh, 3);
      wCtx.fill();

      wCtx.strokeStyle = 'rgba(220, 212, 198, 0.14)';
      wCtx.lineWidth = 1;
      wCtx.stroke();

      const bv = 175 + Math.floor(rand() * 65);
      wbCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      wbCtx.beginPath();
      wbCtx.roundRect(x, y, bw, bh, 3);
      wbCtx.fill();
    }
  }
  paintStoneNoise(wCtx, 512, 512, rand, 1600);

  // 5. Shingled Medieval Roof Tiles (256x256 Albedo + Bump)
  const roofCanvas = document.createElement('canvas');
  roofCanvas.width = 256;
  roofCanvas.height = 256;
  const rfCtx = roofCanvas.getContext('2d')!;
  rfCtx.fillStyle = '#252b38';
  rfCtx.fillRect(0, 0, 256, 256);

  const roofBumpCanvas = document.createElement('canvas');
  roofBumpCanvas.width = 256;
  roofBumpCanvas.height = 256;
  const rfbCtx = roofBumpCanvas.getContext('2d')!;
  rfbCtx.fillStyle = '#303030';
  rfbCtx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 12; row++) {
    const y = row * (256 / 12);
    const xOff = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + xOff;
      const shade = 185 + Math.floor(rand() * 45);
      rfCtx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
      rfCtx.beginPath();
      rfCtx.roundRect(x + 2, y + 1, 28, 20, [0, 0, 7, 7]);
      rfCtx.fill();
      rfCtx.strokeStyle = 'rgba(10, 12, 18, 0.55)';
      rfCtx.lineWidth = 1.6;
      rfCtx.stroke();

      rfbCtx.fillStyle = `rgb(${155 + (row % 3) * 28}, ${155 + (row % 3) * 28}, ${155 + (row % 3) * 28})`;
      rfbCtx.beginPath();
      rfbCtx.roundRect(x + 2, y + 1, 28, 20, [0, 0, 7, 7]);
      rfbCtx.fill();
    }
  }

  // 6. Dark Oak Timber Planks (256x256)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wdCtx = woodCanvas.getContext('2d')!;
  wdCtx.fillStyle = '#473020';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 6; p++) {
    const y = p * (256 / 6);
    const tone = 56 + Math.floor(rand() * 24);
    wdCtx.fillStyle = `rgb(${tone + 18}, ${tone}, ${tone - 14})`;
    wdCtx.fillRect(0, y + 1, 256, 256 / 6 - 2);
    for (let g = 0; g < 18; g++) {
      wdCtx.fillStyle = 'rgba(20, 12, 6, 0.14)';
      wdCtx.fillRect(0, y + rand() * (256 / 6), 256, 1.5);
    }
  }

  // 7. Intricate Arcane Rune Circle Texture (512x512 Transparent)
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 512;
  runeCanvas.height = 512;
  const rnCtx = runeCanvas.getContext('2d')!;
  rnCtx.clearRect(0, 0, 512, 512);
  rnCtx.translate(256, 256);

  const glowRing = rnCtx.createRadialGradient(0, 0, 40, 0, 0, 245);
  glowRing.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  glowRing.addColorStop(0.75, 'rgba(56, 189, 248, 0.08)');
  glowRing.addColorStop(0.92, 'rgba(186, 230, 253, 0.35)');
  glowRing.addColorStop(1, 'rgba(56, 189, 248, 0)');
  rnCtx.fillStyle = glowRing;
  rnCtx.beginPath();
  rnCtx.arc(0, 0, 248, 0, Math.PI * 2);
  rnCtx.fill();

  rnCtx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
  rnCtx.lineWidth = 4;
  rnCtx.beginPath();
  rnCtx.arc(0, 0, 224, 0, Math.PI * 2);
  rnCtx.stroke();

  rnCtx.lineWidth = 2.5;
  rnCtx.beginPath();
  rnCtx.arc(0, 0, 192, 0, Math.PI * 2);
  rnCtx.stroke();

  // Inner hexagram / star geometry
  for (let pass = 0; pass < 2; pass++) {
    rnCtx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 + (pass * Math.PI) / 3;
      const px = Math.cos(a) * 188;
      const py = Math.sin(a) * 188;
      if (i === 0) rnCtx.moveTo(px, py);
      else rnCtx.lineTo(px, py);
    }
    rnCtx.stroke();
  }

  // Radial rune ticks between outer rings
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    rnCtx.save();
    rnCtx.rotate(a);
    rnCtx.beginPath();
    rnCtx.moveTo(198, -4);
    rnCtx.lineTo(216, 0);
    rnCtx.lineTo(198, 4);
    rnCtx.stroke();
    rnCtx.restore();
  }

  // 8. Soft Luminous Glow Sprite (128x128)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const glCtx = glowCanvas.getContext('2d')!;
  const glGrad = glCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)');
  glGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.18)');
  glGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);

  // 9. Soft Radial Contact Shadow Disc (128x128)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);

  // 10. Stratified Mountain / Cliff Granite Rock PBR (512x512 Albedo + Crevice Bump)
  const rockCanvas = document.createElement('canvas');
  rockCanvas.width = 512;
  rockCanvas.height = 512;
  const rkCtx = rockCanvas.getContext('2d')!;
  const rockBumpCanvas = document.createElement('canvas');
  rockBumpCanvas.width = 512;
  rockBumpCanvas.height = 512;
  const rkbCtx = rockBumpCanvas.getContext('2d')!;

  rkCtx.fillStyle = '#5a626d';
  rkCtx.fillRect(0, 0, 512, 512);
  rkbCtx.fillStyle = '#7c7c7c';
  rkbCtx.fillRect(0, 0, 512, 512);

  // Horizontal sedimentary / granite strata bands
  for (let band = 0; band < 32; band++) {
    const by = (band / 32) * 512;
    const bh = 10 + rand() * 18;
    const shade = 74 + Math.floor(rand() * 44);
    const warm = Math.floor((rand() - 0.45) * 14);
    rkCtx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade + 8})`;
    rkCtx.fillRect(0, by, 512, bh);

    const bShade = 95 + Math.floor(rand() * 90);
    rkbCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    rkbCtx.fillRect(0, by, 512, bh);

    // Dark stratification crevice seam
    rkCtx.strokeStyle = 'rgba(20,24,30,0.52)';
    rkCtx.lineWidth = 1.5 + rand() * 2.2;
    rkCtx.beginPath();
    rkCtx.moveTo(0, by);
    for (let x = 32; x <= 512; x += 32) {
      rkCtx.lineTo(x, by + (rand() - 0.5) * 7);
    }
    rkCtx.stroke();

    rkbCtx.strokeStyle = 'rgba(18,18,18,0.85)';
    rkbCtx.lineWidth = 2.5;
    rkbCtx.beginPath();
    rkbCtx.moveTo(0, by);
    for (let x = 32; x <= 512; x += 32) {
      rkbCtx.lineTo(x, by + (rand() - 0.5) * 7);
    }
    rkbCtx.stroke();
  }

  // Diagonal angular rock fracture planes
  for (let f = 0; f < 46; f++) {
    const fx = rand() * 512;
    const fy = rand() * 512;
    const len = 35 + rand() * 95;
    const ang = (rand() - 0.5) * 1.4;
    const ex = fx + Math.cos(ang) * len;
    const ey = fy + Math.sin(ang) * len;

    rkCtx.strokeStyle = f % 3 === 0 ? 'rgba(215,222,232,0.22)' : 'rgba(16,20,26,0.45)';
    rkCtx.lineWidth = 1.2 + rand() * 2.0;
    rkCtx.beginPath();
    rkCtx.moveTo(fx, fy);
    rkCtx.lineTo((fx + ex) * 0.5 + (rand() - 0.5) * 12, (fy + ey) * 0.5 + (rand() - 0.5) * 12);
    rkCtx.lineTo(ex, ey);
    rkCtx.stroke();

    rkbCtx.strokeStyle = f % 3 === 0 ? 'rgba(225,225,225,0.45)' : 'rgba(15,15,15,0.75)';
    rkbCtx.lineWidth = 2;
    rkbCtx.beginPath();
    rkbCtx.moveTo(fx, fy);
    rkbCtx.lineTo(ex, ey);
    rkbCtx.stroke();
  }
  // Subtle mineral pitting & olive lichen patches
  for (let p = 0; p < 180; p++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const pr = 2 + rand() * 8;
    rkCtx.fillStyle = p % 7 === 0 ? 'rgba(84,110,72,0.16)' : p % 2 === 0 ? 'rgba(235,240,248,0.08)' : 'rgba(18,22,28,0.14)';
    rkCtx.beginPath();
    rkCtx.arc(px, py, pr, 0, Math.PI * 2);
    rkCtx.fill();
  }
  paintStoneNoise(rkCtx, 512, 512, rand, 1800);
  paintStoneNoise(rkbCtx, 512, 512, rand, 1400);

  // 11. Deep Furrowed Medieval Tree Bark PBR (512x512 Albedo + Vertical Ridge Bump)
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 512;
  barkCanvas.height = 512;
  const bkCtx = barkCanvas.getContext('2d')!;
  const barkBumpCanvas = document.createElement('canvas');
  barkBumpCanvas.width = 512;
  barkBumpCanvas.height = 512;
  const bkbCtx = barkBumpCanvas.getContext('2d')!;

  bkCtx.fillStyle = '#4c3828';
  bkCtx.fillRect(0, 0, 512, 512);
  bkbCtx.fillStyle = '#6c6c6c';
  bkbCtx.fillRect(0, 0, 512, 512);

  for (let strip = 0; strip < 78; strip++) {
    const sx = rand() * 512;
    const sw = 4 + rand() * 14;
    const shadeR = 58 + Math.floor(rand() * 38);
    const shadeG = 42 + Math.floor(rand() * 28);
    const shadeB = 30 + Math.floor(rand() * 20);
    bkCtx.fillStyle = `rgb(${shadeR},${shadeG},${shadeB})`;
    bkCtx.fillRect(sx, 0, sw, 512);

    const bVal = 90 + Math.floor(rand() * 115);
    bkbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bkbCtx.fillRect(sx, 0, sw, 512);

    // Deep vertical bark furrow crack
    bkCtx.strokeStyle = 'rgba(22,14,9,0.72)';
    bkCtx.lineWidth = 1.5 + rand() * 2.2;
    bkCtx.beginPath();
    bkCtx.moveTo(sx, 0);
    for (let y = 32; y <= 512; y += 32) {
      bkCtx.lineTo(sx + (rand() - 0.5) * 6, y);
    }
    bkCtx.stroke();

    bkbCtx.strokeStyle = 'rgba(12,12,12,0.9)';
    bkbCtx.lineWidth = 2.6;
    bkbCtx.beginPath();
    bkbCtx.moveTo(sx, 0);
    for (let y = 32; y <= 512; y += 32) {
      bkbCtx.lineTo(sx + (rand() - 0.5) * 6, y);
    }
    bkbCtx.stroke();
  }
  // Bark knots & mossy accents
  for (let k = 0; k < 22; k++) {
    const kx = rand() * 512;
    const ky = rand() * 512;
    const kr = 6 + rand() * 14;
    bkCtx.fillStyle = k % 3 === 0 ? 'rgba(66,94,54,0.22)' : 'rgba(26,18,12,0.45)';
    bkCtx.beginPath();
    bkCtx.ellipse(kx, ky, kr * 0.65, kr * 1.4, 0, 0, Math.PI * 2);
    bkCtx.fill();
  }
  paintStoneNoise(bkCtx, 512, 512, rand, 1100);

  const cobbleMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(cobbleCanvas, resScale)),
    true,
    10,
    8,
    initialAniso,
  );
  const cobbleBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(cobbleBumpCanvas, resScale)),
    false,
    10,
    8,
    initialAniso,
  );
  const grassMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(grassCanvas, resScale)),
    true,
    22,
    22,
    initialAniso,
  );
  const grassBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(grassBumpCanvas, resScale)),
    false,
    22,
    22,
    initialAniso,
  );
  const roadMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(roadCanvas, resScale)),
    true,
    1,
    8,
    initialAniso,
  );
  const roadBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(roadBumpCanvas, resScale)),
    false,
    1,
    8,
    initialAniso,
  );
  const stoneWallMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(wallCanvas, resScale)),
    true,
    2.5,
    2,
    initialAniso,
  );
  const stoneWallBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(wallBumpCanvas, resScale)),
    false,
    2.5,
    2,
    initialAniso,
  );
  const roofTileMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(roofCanvas, resScale)),
    true,
    3,
    2,
    initialAniso,
  );
  const roofTileBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(roofBumpCanvas, resScale)),
    false,
    3,
    2,
    initialAniso,
  );
  const woodPlankMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(woodCanvas, resScale)),
    true,
    2,
    2,
    initialAniso,
  );
  const rockMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(rockCanvas, resScale)),
    true,
    2,
    2,
    initialAniso,
  );
  const rockBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(rockBumpCanvas, resScale)),
    false,
    2,
    2,
    initialAniso,
  );
  const barkMap = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(barkCanvas, resScale)),
    true,
    2,
    3,
    initialAniso,
  );
  const barkBump = configureTexture(
    new THREE.CanvasTexture(downsampleCanvasIfNeeded(barkBumpCanvas, resScale)),
    false,
    2,
    3,
    initialAniso,
  );

  const runeCircleTex = new THREE.CanvasTexture(downsampleCanvasIfNeeded(runeCanvas, resScale));
  runeCircleTex.colorSpace = THREE.SRGBColorSpace;
  runeCircleTex.anisotropy = initialAniso;

  const softGlowTex = new THREE.CanvasTexture(glowCanvas);
  softGlowTex.colorSpace = THREE.SRGBColorSpace;

  const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
  contactShadowTex.colorSpace = THREE.SRGBColorSpace;

  const allMipTextures = [
    cobbleMap,
    cobbleBump,
    grassMap,
    grassBump,
    roadMap,
    roadBump,
    stoneWallMap,
    stoneWallBump,
    roofTileMap,
    roofTileBump,
    woodPlankMap,
    rockMap,
    rockBump,
    barkMap,
    barkBump,
    runeCircleTex,
  ];

  const setAnisotropyCap = (cap: number) => {
    const clamped = Math.max(1, Math.min(maxAnisotropy, cap));
    for (const tex of allMipTextures) {
      if (tex.anisotropy !== clamped) {
        tex.anisotropy = clamped;
        tex.needsUpdate = true;
      }
    }
  };

  return {
    cobbleMap,
    cobbleBump,
    grassMap,
    grassBump,
    roadMap,
    roadBump,
    stoneWallMap,
    stoneWallBump,
    roofTileMap,
    roofTileBump,
    woodPlankMap,
    rockMap,
    rockBump,
    barkMap,
    barkBump,
    runeCircleTex,
    softGlowTex,
    contactShadowTex,
    setAnisotropyCap,
    dispose: () => {
      cobbleMap.dispose();
      cobbleBump.dispose();
      grassMap.dispose();
      grassBump.dispose();
      roadMap.dispose();
      roadBump.dispose();
      stoneWallMap.dispose();
      stoneWallBump.dispose();
      roofTileMap.dispose();
      roofTileBump.dispose();
      woodPlankMap.dispose();
      rockMap.dispose();
      rockBump.dispose();
      barkMap.dispose();
      barkBump.dispose();
      runeCircleTex.dispose();
      softGlowTex.dispose();
      contactShadowTex.dispose();
    },
  };
}
