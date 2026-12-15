import * as THREE from 'three';
import {
  AgeLook,
  BeardStyleId,
  ScarStyleId,
  SKIN_TONES,
  SkinToneId,
} from './characterAppearance';

/**
 * Shared procedural PBR texture & surface library for heroes, NPCs, and monsters.
 * All maps are cached in memory to prevent redundant Canvas/GPU uploads across entities.
 */

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
let sharedMetalBump: THREE.CanvasTexture | null = null;
let sharedMetalRough: THREE.CanvasTexture | null = null;
let sharedClothBump: THREE.CanvasTexture | null = null;
let sharedLeatherBump: THREE.CanvasTexture | null = null;
let sharedSkinBump: THREE.CanvasTexture | null = null;
let sharedScaleTex: THREE.CanvasTexture | null = null;
let sharedScaleBump: THREE.CanvasTexture | null = null;
let sharedFurTex: THREE.CanvasTexture | null = null;
let sharedBoneTex: THREE.CanvasTexture | null = null;
let sharedRockTex: THREE.CanvasTexture | null = null;
let sharedRockBump: THREE.CanvasTexture | null = null;

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toRepeatTex(canvas: HTMLCanvasElement, isColor: boolean, rx = 2, ry = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.needsUpdate = true;
  return tex;
}

export function getHammeredMetalMaps(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  if (!sharedMetalBump || !sharedMetalRough) {
    const rand = seeded(1103);
    const [bC, bCtx] = makeCanvas(256, 256);
    const [rC, rCtx] = makeCanvas(256, 256);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);
    rCtx.fillStyle = '#525252';
    rCtx.fillRect(0, 0, 256, 256);

    // Subtle brushed steel grain + hammered dimples + engraved filigree lines
    for (let i = 0; i < 650; i++) {
      const y = rand() * 256;
      const shade = 110 + Math.floor(rand() * 40);
      bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
      bCtx.fillRect(rand() * 256, y, 14 + rand() * 36, 1.2);
    }
    for (let i = 0; i < 120; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const rad = 4 + rand() * 10;
      const g = bCtx.createRadialGradient(x, y, 1, x, y, rad);
      g.addColorStop(0, 'rgba(170,170,170,0.22)');
      g.addColorStop(1, 'rgba(90,90,90,0)');
      bCtx.fillStyle = g;
      bCtx.beginPath();
      bCtx.arc(x, y, rad, 0, Math.PI * 2);
      bCtx.fill();

      const rv = 45 + Math.floor(rand() * 55);
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.25)`;
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();
    }
    // Fine edge bevel grooves
    bCtx.strokeStyle = 'rgba(220,220,220,0.25)';
    bCtx.lineWidth = 2;
    bCtx.strokeRect(10, 10, 236, 236);

    sharedMetalBump = toRepeatTex(bC, false, 2, 2);
    sharedMetalRough = toRepeatTex(rC, false, 2, 2);
  }
  return { bumpMap: sharedMetalBump, roughnessMap: sharedMetalRough };
}

export function getClothBumpMap(): THREE.CanvasTexture {
  if (!sharedClothBump) {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#787878';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 4) {
        const alt = ((x + y) / 4) % 2 === 0;
        ctx.fillStyle = alt ? '#989898' : '#585858';
        ctx.fillRect(x, y, 3, 2);
      }
    }
    sharedClothBump = toRepeatTex(c, false, 6, 6);
  }
  return sharedClothBump;
}

export function getLeatherBumpMap(): THREE.CanvasTexture {
  if (!sharedLeatherBump) {
    const rand = seeded(2209);
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#707070';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      const v = 95 + Math.floor(rand() * 75);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(rand() * 128, rand() * 128, 1.5 + rand() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    sharedLeatherBump = toRepeatTex(c, false, 3, 3);
  }
  return sharedLeatherBump;
}

export function getSkinBumpMap(): THREE.CanvasTexture {
  if (!sharedSkinBump) {
    const rand = seeded(3301);
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) {
      const v = 114 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      ctx.fillRect(rand() * 128, rand() * 128, 1.6, 1.6);
    }
    sharedSkinBump = toRepeatTex(c, false, 2, 2);
  }
  return sharedSkinBump;
}

/**
 * Generates an expressive, anatomically shaded 512x512 stylized humanoid face texture
 * aligned with our sculpted LatheGeometry cranium UV space (face centered at U=0.5, V=0.45..0.68).
 */
export function getHumanoidFaceTexture(params: {
  skinTone: SkinToneId;
  eyeColorHex: number;
  scarStyle: ScarStyleId;
  beardStyle: BeardStyleId;
  ageLook: AgeLook;
  isFemale: boolean;
}): THREE.CanvasTexture {
  const key = `${params.skinTone}_${params.eyeColorHex.toString(16)}_${params.scarStyle}_${params.beardStyle}_${params.ageLook}_${params.isFemale ? 'f' : 'm'}`;
  const existing = faceTextureCache.get(key);
  if (existing) return existing;

  const skin = SKIN_TONES[params.skinTone] ?? SKIN_TONES.fair;
  const [c, ctx] = makeCanvas(512, 512);

  // Base skin fill with subtle warm-cool subsurface gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, skin.highlightHex);
  baseGrad.addColorStop(0.55, skin.baseHex);
  baseGrad.addColorStop(1, skin.shadowHex);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted forehead, nose-bridge & cheekbone luminosity
  const cx = 256;
  const cheekL = ctx.createRadialGradient(cx - 48, 286, 4, cx - 48, 286, 44);
  cheekL.addColorStop(0, `${skin.blushHex}66`);
  cheekL.addColorStop(1, `${skin.blushHex}00`);
  ctx.fillStyle = cheekL;
  ctx.fillRect(cx - 95, 240, 95, 95);

  const cheekR = ctx.createRadialGradient(cx + 48, 286, 4, cx + 48, 286, 44);
  cheekR.addColorStop(0, `${skin.blushHex}66`);
  cheekR.addColorStop(1, `${skin.blushHex}00`);
  ctx.fillStyle = cheekR;
  ctx.fillRect(cx, 240, 95, 95);

  // Soft eye-socket ambient occlusion shading
  for (const side of [-1, 1]) {
    const ex = cx + side * 36;
    const ey = 248;
    const sock = ctx.createRadialGradient(ex, ey, 4, ex, ey, 28);
    sock.addColorStop(0, `${skin.shadowHex}88`);
    sock.addColorStop(1, `${skin.shadowHex}00`);
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 28, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyelid crease & subtle lashes
    ctx.strokeStyle = 'rgba(32, 22, 18, 0.55)';
    ctx.lineWidth = params.isFemale ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.arc(ex, ey + 2, 16, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }

  // Subtle nose bridge highlight & nostril shadows
  const noseGrad = ctx.createLinearGradient(cx, 232, cx, 294);
  noseGrad.addColorStop(0, `${skin.highlightHex}55`);
  noseGrad.addColorStop(1, `${skin.shadowHex}55`);
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 5, 238, 10, 52);

  // Sculpted lip shading on skin map (reinforces 3D modeled lips)
  ctx.fillStyle = skin.lipHex;
  ctx.beginPath();
  ctx.ellipse(cx, 326, params.isFemale ? 18 : 20, params.isFemale ? 6.5 : 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(42, 20, 18, 0.52)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 19, 326);
  ctx.quadraticCurveTo(cx, 329, cx + 19, 326);
  ctx.stroke();

  // Seasoned / Elder subtle expression lines
  if (params.ageLook === 'seasoned' || params.ageLook === 'elder') {
    ctx.strokeStyle = `${skin.shadowHex}99`;
    ctx.lineWidth = params.ageLook === 'elder' ? 2.4 : 1.5;
    // Forehead lines
    ctx.beginPath();
    ctx.moveTo(cx - 42, 198);
    ctx.quadraticCurveTo(cx, 194, cx + 42, 198);
    ctx.stroke();
    // Nasolabial lines
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 16, 296);
      ctx.quadraticCurveTo(cx + side * 26, 314, cx + side * 24, 336);
      ctx.stroke();
    }
  }

  // Stubble shading along jawline for stubble / trimmed beards
  if (params.beardStyle === 'stubble' || params.beardStyle === 'trimmed') {
    const stub = ctx.createLinearGradient(0, 312, 0, 385);
    stub.addColorStop(0, 'rgba(32, 24, 20, 0)');
    stub.addColorStop(0.45, 'rgba(32, 24, 20, 0.28)');
    stub.addColorStop(1, 'rgba(24, 18, 14, 0.42)');
    ctx.fillStyle = stub;
    ctx.beginPath();
    ctx.ellipse(cx, 354, 72, 46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Facial scars or arcane runic markings
  if (params.scarStyle === 'brow_slash') {
    ctx.strokeStyle = '#7c2d28';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx + 22, 212);
    ctx.lineTo(cx + 42, 276);
    ctx.stroke();
    ctx.strokeStyle = `${skin.highlightHex}88`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + 25, 212);
    ctx.lineTo(cx + 45, 276);
    ctx.stroke();
  } else if (params.scarStyle === 'cheek_scar') {
    ctx.strokeStyle = '#7f2f2b';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 58, 278);
    ctx.lineTo(cx - 24, 304);
    ctx.stroke();
  } else if (params.scarStyle === 'arcane_rune') {
    const runeColor = `#${params.eyeColorHex.toString(16).padStart(6, '0')}`;
    ctx.strokeStyle = runeColor;
    ctx.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      const rx = cx + side * 52;
      ctx.beginPath();
      ctx.moveTo(rx, 266);
      ctx.lineTo(rx + side * 12, 282);
      ctx.lineTo(rx - side * 4, 298);
      ctx.stroke();
    }
    // Forehead sigil diamond
    ctx.beginPath();
    ctx.moveTo(cx, 198);
    ctx.lineTo(cx + 8, 210);
    ctx.lineTo(cx, 222);
    ctx.lineTo(cx - 8, 210);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Generates realistic layered eye iris texture for 3D eyeballs (sclera + colored iris + pupil + glint).
 */
const eyeTextureCache = new Map<number, THREE.CanvasTexture>();
export function getEyeballTexture(irisHex: number): THREE.CanvasTexture {
  const cached = eyeTextureCache.get(irisHex);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(128, 128);
  // Warm realistic sclera
  const sclera = ctx.createRadialGradient(64, 64, 16, 64, 64, 64);
  sclera.addColorStop(0, '#f8f5f0');
  sclera.addColorStop(0.75, '#e8e0d8');
  sclera.addColorStop(1, '#c5b8ae');
  ctx.fillStyle = sclera;
  ctx.fillRect(0, 0, 128, 128);

  const irisColor = new THREE.Color(irisHex);
  const darkRim = irisColor.clone().multiplyScalar(0.35);
  const brightInner = irisColor.clone().lerp(new THREE.Color(0xffffff), 0.35);

  // Outer limbal ring
  ctx.fillStyle = `#${darkRim.getHexString()}`;
  ctx.beginPath();
  ctx.arc(64, 64, 28, 0, Math.PI * 2);
  ctx.fill();

  // Iris gradient
  const ig = ctx.createRadialGradient(64, 64, 6, 64, 64, 25);
  ig.addColorStop(0, `#${brightInner.getHexString()}`);
  ig.addColorStop(0.55, `#${irisColor.getHexString()}`);
  ig.addColorStop(1, `#${darkRim.getHexString()}`);
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 11, 64 + Math.sin(a) * 11);
    ctx.lineTo(64 + Math.cos(a) * 23, 64 + Math.sin(a) * 23);
    ctx.stroke();
  }

  // Deep dark pupil
  ctx.fillStyle = '#090b10';
  ctx.beginPath();
  ctx.arc(64, 64, 11, 0, Math.PI * 2);
  ctx.fill();

  // Crisp studio catchlight glints
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(57, 56, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(71, 70, 2.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  eyeTextureCache.set(irisHex, tex);
  return tex;
}

/**
 * Shared procedural creature skin textures (scales, fur, bone, fractured stone).
 */
export function getDragonScaleMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (!sharedScaleTex || !sharedScaleBump) {
    const [c, ctx] = makeCanvas(256, 256);
    const [bc, bctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#3b1016';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#202020';
    bctx.fillRect(0, 0, 256, 256);

    const rows = 10;
    const cols = 8;
    const rw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r <= rows; r++) {
      const ox = (r % 2) * (rw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * rw + ox;
        const y = r * rh;
        const g = ctx.createRadialGradient(x + rw * 0.5, y + rh * 0.35, 2, x + rw * 0.5, y + rh * 0.5, rw * 0.65);
        g.addColorStop(0, '#991b1b');
        g.addColorStop(0.7, '#5c1218');
        g.addColorStop(1, '#22080c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + rw * 0.5, y + rh * 0.4, rw * 0.52, 0, Math.PI);
        ctx.closePath();
        ctx.fill();

        bctx.fillStyle = '#d0d0d0';
        bctx.beginPath();
        bctx.arc(x + rw * 0.5, y + rh * 0.4, rw * 0.48, 0, Math.PI);
        bctx.closePath();
        bctx.fill();
      }
    }
    sharedScaleTex = toRepeatTex(c, true, 3, 3);
    sharedScaleBump = toRepeatTex(bc, false, 3, 3);
  }
  return { map: sharedScaleTex, bumpMap: sharedScaleBump };
}

export function getWolfFurTexture(): THREE.CanvasTexture {
  if (!sharedFurTex) {
    const rand = seeded(7712);
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#293446';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const tone = rand() > 0.65 ? '#52627a' : rand() > 0.3 ? '#1e2736' : '#39475e';
      ctx.strokeStyle = tone;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 4, y + 8 + rand() * 8);
      ctx.stroke();
    }
    sharedFurTex = toRepeatTex(c, true, 2, 2);
  }
  return sharedFurTex;
}

export function getWeatheredBoneTexture(): THREE.CanvasTexture {
  if (!sharedBoneTex) {
    const rand = seeded(9904);
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#d6cfc2';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 118, 98, 0.16)' : 'rgba(248, 244, 232, 0.18)';
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 6, 1 + rand() * 3);
    }
    // Fine bone hairline fractures
    ctx.strokeStyle = 'rgba(72, 62, 48, 0.42)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 28, y + (rand() - 0.5) * 28);
      ctx.stroke();
    }
    sharedBoneTex = toRepeatTex(c, true, 1, 1);
  }
  return sharedBoneTex;
}

export function getGolemStoneMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (!sharedRockTex || !sharedRockBump) {
    const rand = seeded(5519);
    const [c, ctx] = makeCanvas(256, 256);
    const [bc, bctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#404752';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#757575';
    bctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 320; i++) {
      const s = 48 + Math.floor(rand() * 44);
      ctx.fillStyle = `rgb(${s},${s + 4},${s + 10})`;
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 6 + rand() * 18;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const bv = 90 + Math.floor(rand() * 110);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }
    // Glowing rune fissure veins
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 4;
    for (let i = 0; i < 7; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const x2 = x + (rand() - 0.5) * 90;
      const y2 = y + (rand() - 0.5) * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x2, y2);
      bctx.stroke();
    }

    sharedRockTex = toRepeatTex(c, true, 2, 2);
    sharedRockBump = toRepeatTex(bc, false, 2, 2);
  }
  return { map: sharedRockTex, bumpMap: sharedRockBump };
}
