/**
 * Procedural Stylized-Realistic Foliage, Multi-Species Trees, Wind Shaders & Stratified Geology Factory
 *
 * Builds composite merged BufferGeometries (zero lollipop spheres or smooth single-cone pines)
 * designed for InstancedMesh batching + GPU vertex-shader wind sway & player proximity bending.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface InstancedTransform {
  x: number;
  y: number;
  z: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  rotY?: number;
  rotX?: number;
  rotZ?: number;
  tintHex?: number;
}

export interface TreeSpeciesGeometries {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  accent?: THREE.BufferGeometry;
}

/**
 * Shared GPU uniform values updated once per frame in WorldSceneManager (zero per-frame allocations).
 */
export const WORLD_WIND_UNIFORMS = {
  uWindTime: { value: 0 },
  uPlayerPos: { value: new THREE.Vector3(0, 0, 6.5) },
};

export interface WindSwayOptions {
  strength?: number;
  speed?: number;
  /** Radius in meters around the hero where ground vegetation bends organically away */
  playerBendRadius?: number;
  /** Local Y below which vertices stay rooted to the ground/trunk */
  baseHeight?: number;
  /** Vertical span over which wind flexibility ramps from 0 to 1 */
  flexSpan?: number;
}

/**
 * Injects GPU vertex-shader wind sway + optional player-proximity grass/fern bending into any
 * MeshStandardMaterial via `onBeforeCompile`. Works seamlessly on both Mesh and InstancedMesh.
 */
export function applyWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  opts: WindSwayOptions = {},
): THREE.MeshStandardMaterial {
  const strength = opts.strength ?? 0.16;
  const speed = opts.speed ?? 1.75;
  const bendRadius = opts.playerBendRadius ?? 0.0;
  const baseHeight = opts.baseHeight ?? 0.08;
  const flexSpan = Math.max(0.25, opts.flexSpan ?? 1.4);

  mat.customProgramCacheKey = () =>
    `valdris_wind_${strength.toFixed(2)}_${speed.toFixed(2)}_${bendRadius.toFixed(2)}_${baseHeight.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WORLD_WIND_UNIFORMS.uWindTime;
    shader.uniforms.uPlayerPos = WORLD_WIND_UNIFORMS.uPlayerPos;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;
uniform vec3 uPlayerPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float windFlex = clamp((position.y - ${baseHeight.toFixed(3)}) / ${flexSpan.toFixed(3)}, 0.0, 1.0);
  windFlex = windFlex * windFlex;
  vec3 worldAnchor = (modelMatrix * vec4(position, 1.0)).xyz;
  #ifdef USE_INSTANCING
    worldAnchor = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
  #endif
  float gust = sin(uWindTime * ${speed.toFixed(3)} + worldAnchor.x * 0.42 + worldAnchor.z * 0.34)
             + 0.45 * cos(uWindTime * ${(speed * 1.68).toFixed(3)} + worldAnchor.z * 0.78 - worldAnchor.x * 0.25);
  transformed.x += gust * ${strength.toFixed(4)} * windFlex;
  transformed.z += gust * ${(strength * 0.65).toFixed(4)} * windFlex;
  ${
    bendRadius > 0.05
      ? `
  vec2 toVert = worldAnchor.xz - uPlayerPos.xz;
  float pDist = length(toVert);
  float bendT = (1.0 - smoothstep(0.15, ${bendRadius.toFixed(3)}, pDist)) * windFlex;
  if (bendT > 0.001 && pDist > 0.01) {
    vec2 pushDir = toVert / pDist;
    transformed.x += pushDir.x * bendT * 0.42;
    transformed.z += pushDir.y * bendT * 0.42;
    transformed.y -= bendT * 0.16;
  }`
      : ''
  }
}`,
      );
  };
  return mat;
}

function deterministicRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/** Normalizes BufferGeometry attributes so mergeGeometries never mismatches index/UV/normal */
function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const n = normalizeForMerge(p);
    p.dispose();
    return n;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((n) => n.dispose());
  if (!merged) {
    throw new Error('foliageFactory: failed to merge BufferGeometries');
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/** Applies organic deterministic displacement to a geometry for natural jagged silhouettes */
function sculptOrganicCluster(
  geo: THREE.BufferGeometry,
  seed: number,
  ampXZ: number,
  ampY: number,
  flattenBottom = false,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = Math.sin(vx * 3.1 + seed * 1.7) * Math.cos(vz * 2.9 - seed);
    const n2 = Math.cos(vy * 4.2 + vx * 2.3 + seed * 0.7);
    const dx = vx * (1 + n1 * ampXZ);
    const dz = vz * (1 + n2 * ampXZ);
    let dy = vy * (1 + (n1 + n2) * 0.5 * ampY);
    if (flattenBottom && dy < 0) {
      dy *= 0.38;
    }
    pos.setXYZ(i, dx, dy, dz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1. BROADLEAF OAK TREE
 * Flared exposed buttress roots, curved gnarled bark trunk, 5 reaching forked limbs,
 * and an irregular 12-bough layered leafy crown with light-catching gaps.
 */
export function createOakTreeGeometries(): TreeSpeciesGeometries {
  const trunkParts: THREE.BufferGeometry[] = [];

  const lowerTrunk = new THREE.CylinderGeometry(0.3, 0.62, 2.25, 7, 2);
  lowerTrunk.translate(0, 1.08, 0);
  trunkParts.push(lowerTrunk);

  const upperTrunk = new THREE.CylinderGeometry(0.19, 0.31, 1.85, 6, 1);
  upperTrunk.rotateZ(0.09);
  upperTrunk.translate(-0.09, 2.88, 0.05);
  trunkParts.push(upperTrunk);

  // 5 flared buttress roots gripping the earth
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.25;
    const root = new THREE.CylinderGeometry(0.09, 0.26, 1.32, 5, 1);
    root.rotateZ(0.84);
    root.rotateY(ang);
    root.translate(Math.cos(ang) * 0.48, 0.24, Math.sin(ang) * 0.48);
    trunkParts.push(root);
  }

  // Primary structural branches spreading asymmetrically into canopy
  const branches: Array<[number, number, number, number, number, number]> = [
    [0.64, 0.25, 0.72, 2.58, 0.36, 2.05],
    [-0.58, 2.05, -0.66, 2.82, 0.26, 1.95],
    [0.56, 3.85, 0.18, 2.98, -0.68, 1.9],
    [-0.48, 5.15, -0.32, 3.22, -0.52, 1.75],
    [0.36, 1.15, 0.48, 3.45, -0.22, 1.55],
  ];
  for (const [tilt, yaw, tx, ty, tz, len] of branches) {
    const b = new THREE.CylinderGeometry(0.06, 0.17, len, 5, 1);
    b.rotateZ(tilt);
    b.rotateY(yaw);
    b.translate(tx, ty, tz);
    trunkParts.push(b);
  }

  // 12 asymmetric sculpted leaf-pad boughs (layered natural silhouettes, zero lollipop spheres)
  const canopyParts: THREE.BufferGeometry[] = [];
  const crownSpecs: Array<[number, number, number, number, number, number, number]> = [
    [0.0, 4.75, 0.0, 1.72, 1.05, 1.62, 11],
    [1.42, 3.92, 0.72, 1.42, 0.86, 1.32, 23],
    [-1.38, 4.02, 0.56, 1.36, 0.84, 1.26, 37],
    [0.52, 4.18, -1.38, 1.38, 0.88, 1.32, 53],
    [-0.96, 3.82, -1.16, 1.24, 0.78, 1.18, 71],
    [1.08, 4.92, -0.52, 1.18, 0.74, 1.12, 89],
    [-0.74, 5.02, 0.62, 1.14, 0.72, 1.06, 103],
    [0.14, 5.56, -0.1, 1.04, 0.66, 0.96, 127],
    [1.82, 3.48, -0.18, 0.96, 0.62, 0.92, 149],
    [-1.72, 3.55, -0.32, 0.94, 0.58, 0.88, 173],
    [0.08, 3.72, 1.56, 1.06, 0.64, 0.96, 197],
    [-0.22, 4.58, -1.68, 0.92, 0.58, 0.88, 223],
  ];
  for (const [cx, cy, cz, sx, sy, sz, seed] of crownSpecs) {
    const pad = new THREE.IcosahedronGeometry(1.0, 1);
    sculptOrganicCluster(pad, seed, 0.28, 0.2, true);
    pad.scale(sx, sy, sz);
    pad.translate(cx, cy, cz);
    canopyParts.push(pad);
  }

  return {
    trunk: safeMerge(trunkParts),
    canopy: safeMerge(canopyParts),
  };
}

/**
 * Helper: creates an asymmetric drooping conifer bough paddle (organic layered needles, NOT a cone!)
 */
function createConiferBoughPaddle(
  length: number,
  width: number,
  droop: number,
  seed: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(width, 0.22, length, 2, 1, 3);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = (vz + length * 0.5) / length; // 0 at trunk -> 1 at outer tip
    // Taper to ragged needle tip + fan mid-bough width
    const widthProfile = Math.sin(t * Math.PI * 0.88 + 0.15) * (1 - t * 0.42);
    const serration = 1 + Math.sin(t * 14 + seed) * 0.16;
    const nx = vx * Math.max(0.12, widthProfile * serration);
    // Arch out then droop downward naturally
    const archY = Math.sin(t * Math.PI * 0.72) * 0.18 - t * t * droop;
    const thickY = vy * (1 - t * 0.58);
    // Shift so Z=0 attaches to the trunk
    pos.setXYZ(i, nx, thickY + archY, vz + length * 0.5);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/**
 * 2. RAGGED MULTI-BOUGH PINE / CONIFER
 * Tapered bark trunk with root flare, dead lower stubs, and 34 individual drooping asymmetric
 * needle-bough paddles arranged in 6 organic spiral whorls — ZERO stacked smooth cones!
 */
export function createPineTreeGeometries(): TreeSpeciesGeometries {
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainTrunk = new THREE.CylinderGeometry(0.11, 0.42, 6.2, 7, 2);
  mainTrunk.translate(0, 3.1, 0);
  trunkParts.push(mainTrunk);

  // Subtle exposed root spurs
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + 0.5;
    const root = new THREE.CylinderGeometry(0.06, 0.19, 0.95, 4, 1);
    root.rotateZ(0.88);
    root.rotateY(ang);
    root.translate(Math.cos(ang) * 0.32, 0.18, Math.sin(ang) * 0.32);
    trunkParts.push(root);
  }

  // Lower gnarled branch stubs
  for (let i = 0; i < 4; i++) {
    const ang = i * 1.68 + 0.35;
    const stub = new THREE.CylinderGeometry(0.03, 0.08, 0.85, 4, 1);
    stub.rotateZ(1.08);
    stub.rotateY(ang);
    stub.translate(Math.cos(ang) * 0.32, 1.1 + i * 0.28, Math.sin(ang) * 0.32);
    trunkParts.push(stub);
  }

  const canopyParts: THREE.BufferGeometry[] = [];
  const rand = deterministicRand(4099);

  // 6 spiral whorls of individual radiating drooping needle boughs
  const whorls: Array<[number, number, number, number, number]> = [
    // [heightY, boughCount, length, width, droop]
    [2.05, 7, 2.35, 1.22, 0.72],
    [2.95, 7, 2.02, 1.08, 0.62],
    [3.82, 6, 1.68, 0.96, 0.52],
    [4.65, 6, 1.32, 0.82, 0.42],
    [5.38, 5, 0.98, 0.68, 0.32],
    [6.02, 4, 0.66, 0.52, 0.2],
  ];

  for (let w = 0; w < whorls.length; w++) {
    const [y, count, baseLen, baseW, droop] = whorls[w];
    const phase = w * 0.68;
    for (let i = 0; i < count; i++) {
      const ang = phase + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.34;
      const len = baseLen * (0.84 + rand() * 0.32);
      const wid = baseW * (0.85 + rand() * 0.28);
      const bough = createConiferBoughPaddle(len, wid, droop * (0.8 + rand() * 0.4), w * 19 + i * 7);
      bough.rotateZ((rand() - 0.5) * 0.22);
      bough.rotateY(ang);
      bough.translate(0, y + (rand() - 0.5) * 0.26, 0);
      canopyParts.push(bough);
    }
  }

  // Crisp tapered jagged conifer apical leader spire (natural silhouette, zero bulbous oval)
  const spire = new THREE.ConeGeometry(0.38, 1.45, 5, 2);
  sculptOrganicCluster(spire, 311, 0.14, 0.08, false);
  spire.translate(0, 6.72, 0);
  canopyParts.push(spire);

  return {
    trunk: safeMerge(trunkParts),
    canopy: safeMerge(canopyParts),
  };
}

/**
 * 3. GIANT ANCIENT / SPIRIT TREE (Hero Forest Landmark)
 * Massive braided root-flared trunk, sweeping twisted boughs, broad multi-tiered canopy,
 * and bioluminescent runic blossom clusters + hanging moss tendrils beneath the boughs.
 */
export function createAncientSpiritTreeGeometries(): TreeSpeciesGeometries {
  const trunkParts: THREE.BufferGeometry[] = [];
  const base = new THREE.CylinderGeometry(0.68, 1.38, 3.6, 8, 2);
  base.translate(0, 1.72, 0);
  trunkParts.push(base);

  const mid = new THREE.CylinderGeometry(0.46, 0.72, 2.9, 7, 1);
  mid.rotateZ(-0.08);
  mid.translate(0.16, 4.42, 0.08);
  trunkParts.push(mid);

  // 7 heavy arched buttress roots gripping the earth
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.18;
    const root = new THREE.CylinderGeometry(0.18, 0.46, 2.45, 5, 1);
    root.rotateZ(0.92);
    root.rotateY(ang);
    root.translate(Math.cos(ang) * 1.05, 0.42, Math.sin(ang) * 1.05);
    trunkParts.push(root);
  }

  // Sweeping boughs
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.3;
    const bough = new THREE.CylinderGeometry(0.14, 0.32, 3.25, 5, 1);
    bough.rotateZ(0.86);
    bough.rotateY(ang);
    bough.translate(Math.cos(ang) * 1.22, 4.58 + (i % 2) * 0.55, Math.sin(ang) * 1.22);
    trunkParts.push(bough);
  }

  const canopyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const pads: Array<[number, number, number, number, number, number, number]> = [
    [0.0, 6.85, 0.0, 2.95, 1.4, 2.85, 19],
    [2.25, 5.95, 1.15, 2.15, 1.12, 2.02, 31],
    [-2.2, 6.12, 0.95, 2.12, 1.1, 1.98, 43],
    [1.18, 6.02, -2.08, 2.08, 1.12, 1.92, 59],
    [-1.48, 5.88, -1.92, 2.02, 1.06, 1.92, 73],
    [0.2, 7.82, -0.15, 1.85, 1.02, 1.72, 97],
    [2.65, 5.35, -0.45, 1.48, 0.88, 1.42, 131],
    [-2.55, 5.42, -0.58, 1.45, 0.85, 1.38, 157],
  ];
  for (const [cx, cy, cz, sx, sy, sz, seed] of pads) {
    const pad = new THREE.IcosahedronGeometry(1.0, 1);
    sculptOrganicCluster(pad, seed, 0.28, 0.16, true);
    pad.scale(sx, sy, sz);
    pad.translate(cx, cy, cz);
    canopyParts.push(pad);
  }

  // Hanging bioluminescent spirit-blossoms / luminous willow tendrils
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + 0.4;
    const r = 1.95 + (i % 3) * 0.48;
    const bloom = new THREE.OctahedronGeometry(0.24, 0);
    bloom.scale(0.65, 2.15, 0.65);
    bloom.translate(Math.cos(ang) * r, 4.65 + (i % 3) * 0.38, Math.sin(ang) * r);
    accentParts.push(bloom);
  }

  return {
    trunk: safeMerge(trunkParts),
    canopy: safeMerge(canopyParts),
    accent: safeMerge(accentParts),
  };
}

/**
 * 4. DEAD GNARLED / TWISTED TREE (Forest edge, Catacombs, Abyss, Cliffs)
 */
export function createDeadGnarledTreeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lower = new THREE.CylinderGeometry(0.18, 0.46, 2.15, 6, 1);
  lower.rotateZ(0.15);
  lower.translate(0.1, 1.02, 0);
  parts.push(lower);

  const upper = new THREE.CylinderGeometry(0.08, 0.21, 2.15, 5, 1);
  upper.rotateZ(-0.24);
  upper.translate(0.05, 2.88, 0.08);
  parts.push(upper);

  const limbs: Array<[number, number, number, number, number, number]> = [
    [0.98, 0.3, 0.68, 2.25, 0.22, 1.72],
    [-0.88, 2.1, -0.6, 2.58, 0.38, 1.6],
    [0.8, 3.8, 0.22, 3.12, -0.54, 1.45],
    [-0.68, 5.2, -0.36, 3.48, -0.25, 1.18],
  ];
  for (const [rz, ry, tx, ty, tz, len] of limbs) {
    const limb = new THREE.CylinderGeometry(0.03, 0.11, len, 5, 1);
    limb.rotateZ(rz);
    limb.rotateY(ry);
    limb.translate(tx, ty, tz);
    parts.push(limb);
  }
  return safeMerge(parts);
}

/**
 * 5. CURVED DESERT OASIS PALM
 * Segmented gently curving trunk + 10 arching palm frond blades.
 */
export function createDesertPalmGeometries(): TreeSpeciesGeometries {
  const trunkParts: THREE.BufferGeometry[] = [];
  let cx = 0;
  let cy = 0;
  for (let s = 0; s < 5; s++) {
    const segH = 1.08;
    const rBot = 0.27 - s * 0.028;
    const rTop = 0.24 - s * 0.028;
    const seg = new THREE.CylinderGeometry(rTop, rBot, segH, 6, 1);
    const lean = 0.08 + s * 0.055;
    seg.rotateZ(-lean);
    seg.translate(cx + Math.sin(lean) * segH * 0.5, cy + Math.cos(lean) * segH * 0.5, 0);
    trunkParts.push(seg);
    cx += Math.sin(lean) * segH * 0.92;
    cy += Math.cos(lean) * segH * 0.94;
  }

  const canopyParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const droop = i % 2 === 0 ? 0.36 : 0.64;
    const frond = new THREE.BoxGeometry(0.44, 0.05, 2.65, 1, 1, 3);
    const pos = frond.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const vz = pos.getZ(k);
      const vx = pos.getX(k);
      const t = (vz + 1.325) / 2.65;
      const archY = Math.sin(t * Math.PI * 0.85) * 0.56 - t * t * droop * 1.48;
      const taperX = vx * (1 - t * 0.78);
      pos.setXYZ(k, taperX, pos.getY(k) + archY, vz + 1.325);
    }
    pos.needsUpdate = true;
    frond.computeVertexNormals();
    frond.rotateY(ang);
    frond.translate(cx, cy + 0.08, 0);
    canopyParts.push(frond);
  }

  return {
    trunk: safeMerge(trunkParts),
    canopy: safeMerge(canopyParts),
  };
}

/**
 * 6. SNOW-LADEN ALPINE MOUNTAIN SPRUCE
 * Uses the new ragged multi-bough pine silhouette with patchy, organically sculpted
 * snow pillows resting on the upper faces of drooping boughs (ZERO white cone rings!).
 */
export function createMountainSpruceGeometries(): TreeSpeciesGeometries {
  const base = createPineTreeGeometries();
  const snowParts: THREE.BufferGeometry[] = [];
  const rand = deterministicRand(8831);

  const whorls: Array<[number, number, number, number, number]> = [
    [2.16, 7, 1.92, 0.82, 0.58],
    [3.06, 7, 1.66, 0.74, 0.5],
    [3.92, 6, 1.38, 0.64, 0.42],
    [4.75, 6, 1.08, 0.56, 0.34],
    [5.48, 5, 0.82, 0.46, 0.26],
    [6.1, 4, 0.54, 0.38, 0.16],
  ];

  for (let w = 0; w < whorls.length; w++) {
    const [y, count, baseLen, baseW, droop] = whorls[w];
    const phase = w * 0.68;
    for (let i = 0; i < count; i++) {
      // Leave occasional natural wind-blown snowless boughs for realism
      if ((w + i) % 5 === 0) continue;
      const ang = phase + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const len = baseLen * (0.78 + rand() * 0.28);
      const wid = baseW * (0.8 + rand() * 0.25);
      const snowPillow = createConiferBoughPaddle(len, wid, droop * 0.82, w * 23 + i * 11);
      snowPillow.scale(0.92, 0.62, 0.9);
      snowPillow.rotateY(ang);
      snowPillow.translate(0, y + 0.12 + (rand() - 0.5) * 0.14, 0);
      snowParts.push(snowPillow);
    }
  }

  const tipSnow = new THREE.ConeGeometry(0.28, 0.82, 5, 1);
  sculptOrganicCluster(tipSnow, 509, 0.12, 0.08, false);
  tipSnow.translate(0, 6.98, 0);
  snowParts.push(tipSnow);

  return {
    trunk: base.trunk,
    canopy: base.canopy,
    accent: safeMerge(snowParts),
  };
}

/**
 * 7. MOSSY FALLEN FOREST LOG (with broken branch stubs & root collar)
 */
export function createFallenLogGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.32, 0.46, 4.2, 8, 2);
  main.rotateZ(Math.PI / 2);
  main.translate(0, 0.3, 0);
  parts.push(main);

  const stub1 = new THREE.CylinderGeometry(0.07, 0.14, 0.85, 5, 1);
  stub1.rotateZ(0.45);
  stub1.rotateY(0.5);
  stub1.translate(-0.75, 0.62, 0.24);
  parts.push(stub1);

  const stub2 = new THREE.CylinderGeometry(0.05, 0.11, 0.68, 5, 1);
  stub2.rotateZ(-0.55);
  stub2.rotateY(2.2);
  stub2.translate(0.95, 0.56, -0.2);
  parts.push(stub2);

  // Moss cushion clumps along top of fallen timber
  for (let m = 0; m < 3; m++) {
    const moss = new THREE.IcosahedronGeometry(0.28, 1);
    sculptOrganicCluster(moss, 71 + m * 29, 0.25, 0.2, true);
    moss.scale(1.65, 0.45, 0.95);
    moss.translate(-1.05 + m * 1.08, 0.58, (m - 1) * 0.08);
    parts.push(moss);
  }
  return safeMerge(parts);
}

/** Natural ground pebble & small scattered stone cluster */
export function createPebbleScatterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spots: Array<[number, number, number, number, number]> = [
    [0.0, 0.0, 0.24, 0.14, 0.2],
    [0.36, 0.22, 0.16, 0.1, 0.14],
    [-0.28, 0.3, 0.19, 0.11, 0.15],
    [0.14, -0.34, 0.13, 0.08, 0.12],
    [-0.38, -0.18, 0.15, 0.09, 0.16],
  ];
  for (let i = 0; i < spots.length; i++) {
    const [x, z, sx, sy, sz] = spots[i];
    const p = new THREE.DodecahedronGeometry(1.0, 0);
    p.scale(sx, sy, sz);
    p.rotateY(i * 1.15);
    p.translate(x, sy * 0.45, z);
    parts.push(p);
  }
  return safeMerge(parts);
}

/** Low-poly lush meadow grass tuft (6 crossed tapered blades) */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + (i % 2) * 0.25;
    const h = 0.54 + (i % 3) * 0.15;
    const blade = new THREE.ConeGeometry(0.085, h, 3, 1);
    blade.scale(1.0, 1.0, 0.25);
    blade.rotateX(0.24 + (i % 2) * 0.14);
    blade.rotateY(ang);
    blade.translate(Math.cos(ang) * 0.13, h * 0.45, Math.sin(ang) * 0.13);
    parts.push(blade);
  }
  return safeMerge(parts);
}

/** Woodland fern rosette (6 arched radiating fronds) */
export function createFernRosetteGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.15;
    const frond = new THREE.PlaneGeometry(0.28, 0.96, 1, 3);
    const pos = frond.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const vy = pos.getY(k);
      const t = (vy + 0.48) / 0.96;
      const zOut = t * 0.82;
      const yLift = Math.sin(t * Math.PI * 0.78) * 0.44;
      const widthScale = 1 - Math.abs(t - 0.35) * 1.1;
      pos.setXYZ(k, pos.getX(k) * Math.max(0.15, widthScale), yLift, zOut);
    }
    pos.needsUpdate = true;
    frond.computeVertexNormals();
    frond.rotateY(ang);
    parts.push(frond);
  }
  return safeMerge(parts);
}

/** Organic multi-lobe broadleaf shrub / bush */
export function createShrubBushGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lobes: Array<[number, number, number, number, number, number]> = [
    [0, 0.46, 0, 0.68, 0.52, 0.68],
    [0.46, 0.34, 0.25, 0.5, 0.4, 0.48],
    [-0.44, 0.36, 0.23, 0.48, 0.38, 0.46],
    [0.14, 0.35, -0.46, 0.5, 0.4, 0.47],
    [-0.26, 0.32, -0.34, 0.44, 0.35, 0.44],
  ];
  for (let i = 0; i < lobes.length; i++) {
    const [x, y, z, sx, sy, sz] = lobes[i];
    const g = new THREE.IcosahedronGeometry(1.0, 1);
    sculptOrganicCluster(g, 19 + i * 17, 0.24, 0.18, true);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    parts.push(g);
  }
  return safeMerge(parts);
}

/** Cluster of 3 glowing forest mushrooms */
export function createMushroomClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number]> = [
    [0, 0, 0.42, 0.26],
    [0.24, 0.14, 0.3, 0.19],
    [-0.2, 0.16, 0.25, 0.16],
  ];
  for (const [ox, oz, h, capR] of specs) {
    const stem = new THREE.CylinderGeometry(capR * 0.24, capR * 0.34, h, 5, 1);
    stem.translate(ox, h * 0.5, oz);
    parts.push(stem);
    const cap = new THREE.ConeGeometry(capR, capR * 0.72, 7, 1);
    cap.translate(ox, h + capR * 0.22, oz);
    parts.push(cap);
  }
  return safeMerge(parts);
}

/** Delicate wildflower cluster */
export function createWildflowerClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spots: Array<[number, number, number]> = [
    [0, 0, 0.44],
    [0.2, 0.16, 0.36],
    [-0.18, 0.14, 0.39],
  ];
  for (const [ox, oz, h] of spots) {
    const bloom = new THREE.OctahedronGeometry(0.11, 0);
    bloom.scale(1.15, 0.55, 1.15);
    bloom.translate(ox, h, oz);
    parts.push(bloom);
  }
  return safeMerge(parts);
}

/** Riverbank reeds & cattails */
export function createRiverReedGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const ang = i * 1.57 + 0.3;
    const h = 1.18 + (i % 2) * 0.34;
    const stalk = new THREE.CylinderGeometry(0.022, 0.042, h, 4, 1);
    stalk.rotateZ(0.1 * (i % 2 === 0 ? 1 : -1));
    stalk.translate(Math.cos(ang) * 0.18, h * 0.48, Math.sin(ang) * 0.18);
    parts.push(stalk);
  }
  return safeMerge(parts);
}

/**
 * High-detail stratified 3D rock generator (`IcosahedronGeometry(1, 2)` -> multi-faceted
 * sedimentary strata, angular fracture ridges, flat-seated base, and climbable top contour
 * matching `worldExplorationPhysics.ts` `rock_dome` & `plateau` surfaces!).
 */
export function createLayeredRockGeometry(
  seed: number,
  style: 'dome' | 'plateau' | 'crag' = 'dome',
): THREE.BufferGeometry {
  const rand = deterministicRand(seed);
  const raw = new THREE.IcosahedronGeometry(1.0, 2);
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();

  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const p1 = rand() * 6.28;
  const p2 = rand() * 6.28;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const ang = Math.atan2(vz, vx);
    // Horizontal geological strata bands + diagonal angular fracture ridges
    const strata = Math.sin(vy * 7.2 + p1) * 0.075;
    const facet =
      Math.abs(Math.sin(vx * 2.6 + p1) * Math.cos(vz * 2.4 + p2)) * 0.22 +
      Math.cos(ang * 3 + vy * 2.5 + p2) * 0.09;

    let nx = vx * (0.94 + facet + strata);
    let nz = vz * (0.94 + facet * 0.92 - strata * 0.6);

    // Map unit sphere Y [-1..1] -> [0..1] height matching climbable physics surfaces!
    let ny = (vy + 1) * 0.5;
    if (style === 'plateau') {
      // Broad flat walkable mesa summit with steep stratified cliff sides
      if (ny > 0.72) {
        ny = 0.88 + (ny - 0.72) * 0.42;
      } else {
        nx *= 1.06 - ny * 0.14;
        nz *= 1.06 - ny * 0.14;
      }
      ny = Math.min(1.0, ny + strata * 0.18);
    } else if (style === 'dome') {
      // Slightly domed walkable boulder top so hero stands solidly without clipping/floating
      const rNorm = Math.min(1, Math.hypot(vx, vz));
      if (ny > 0.62) {
        const domeCap = 0.82 + 0.18 * Math.sqrt(Math.max(0, 1 - rNorm * rNorm * 0.85));
        ny = Math.min(1.02, domeCap + facet * 0.12);
      } else {
        ny = Math.max(-0.18, ny * 0.96 + strata * 0.15);
      }
    } else {
      // Jagged decorative crag outcrop
      ny = Math.max(-0.2, ny * (0.9 + facet * 0.55) + strata * 0.25);
    }

    // Embed bottom slightly below 0 so rock seats flush on sloped terrain
    if (vy < -0.55) {
      ny = -0.18 + (vy + 0.55) * 0.2;
      nx *= 1.12;
      nz *= 1.12;
    }

    pos.setXYZ(i, nx, ny, nz);
    // Box-like world UV mapping to prevent pole texture distortion
    uv.setXY(i, (nx + nz) * 0.55 + 0.5, ny * 1.15);
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  g.computeVertexNormals();
  return normalizeForMerge(g);
}

/**
 * Craggy, flat-seated natural boulder / cliff rock (faceted mineral planes, never a ball).
 */
export function createCraggyRockGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  if (detail >= 2) {
    return createLayeredRockGeometry(seed, 'crag');
  }
  const rand = deterministicRand(seed);
  const raw = new THREE.IcosahedronGeometry(1.0, 1);
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const p1 = rand() * 6.28;
  const p2 = rand() * 6.28;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ridge =
      Math.abs(Math.sin(vx * 2.4 + p1) * Math.cos(vz * 2.2 + p2)) * 0.3 +
      Math.sin(vy * 3.8 + vx * 1.8) * 0.14;
    const nx = vx * (0.9 + ridge);
    const nz = vz * (0.9 + ridge * 0.92);
    let ny = vy * (0.78 + ridge * 0.62);
    if (ny < -0.25) ny = -0.25 + (ny + 0.25) * 0.22;
    pos.setXYZ(i, nx, ny + 0.32, nz);
    uv.setXY(i, (nx + nz) * 0.55 + 0.5, (ny + 0.32) * 0.9);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  g.computeVertexNormals();
  return normalizeForMerge(g);
}

/**
 * Multi-ridge stratified alpine / canyon mountain massif (replaces single-cone mountains).
 */
export function createMountainRidgeGeometry(
  seed: number,
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 18, 18);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const nx = vx / halfW;
    const nz = vz / halfD;
    const edgeFalloff = Math.max(0, 1 - Math.hypot(nx * 0.92, nz * 0.92));
    // Twin/triple jagged craggy ridges + sharp spine
    const primaryPeak = Math.pow(edgeFalloff, 1.32);
    const subPeak1 = Math.max(0, 1 - Math.hypot((nx - 0.38) * 1.48, (nz + 0.22) * 1.48)) * 0.66;
    const subPeak2 = Math.max(0, 1 - Math.hypot((nx + 0.36) * 1.55, (nz - 0.26) * 1.55)) * 0.52;
    const crag =
      0.7 +
      Math.abs(Math.sin(vx * 0.2 + seed) * Math.cos(vz * 0.22 - seed * 0.6)) * 0.48 +
      Math.sin((vx + vz) * 0.36 + seed) * 0.14;
    const h = Math.max(0, (primaryPeak + subPeak1 * 0.52 + subPeak2 * 0.42) * height * crag);
    // Geological strata ledges
    const terraced = h - Math.sin(h * 1.35) * 0.28 * edgeFalloff;
    pos.setY(i, Math.max(-0.8, terraced));
    uv.setXY(i, vx * 0.16, vz * 0.16 + terraced * 0.12);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return normalizeForMerge(geo);
}

const _instDummy = new THREE.Object3D();
const _instColor = new THREE.Color();

/**
 * Creates a frustum-culled, bounding-sphere-computed InstancedMesh batch with optional
 * per-instance natural tint variation (1 draw call for dozens/hundreds of meshes).
 */
export function createInstancedBatch(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: readonly InstancedTransform[],
  options?: {
    castShadow?: boolean;
    receiveShadow?: boolean;
    name?: string;
    hasColorVariation?: boolean;
  },
): THREE.InstancedMesh {
  const count = Math.max(1, transforms.length);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = options?.castShadow ?? false;
  mesh.receiveShadow = options?.receiveShadow ?? true;
  if (options?.name) mesh.name = options.name;

  const useColor = options?.hasColorVariation ?? transforms.some((t) => t.tintHex !== undefined);
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i];
    _instDummy.position.set(t.x, t.y, t.z);
    _instDummy.rotation.set(t.rotX ?? 0, t.rotY ?? 0, t.rotZ ?? 0);
    _instDummy.scale.set(t.scaleX ?? 1, t.scaleY ?? 1, t.scaleZ ?? 1);
    _instDummy.updateMatrix();
    mesh.setMatrixAt(i, _instDummy.matrix);
    if (useColor) {
      _instColor.setHex(t.tintHex ?? 0xffffff);
      mesh.setColorAt(i, _instColor);
    }
  }
  if (transforms.length === 0) {
    _instDummy.position.set(0, -500, 0);
    _instDummy.scale.set(0.001, 0.001, 0.001);
    _instDummy.updateMatrix();
    mesh.setMatrixAt(0, _instDummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
