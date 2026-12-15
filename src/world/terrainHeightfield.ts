/**
 * Continuous 3D Terrain Heightfield & Biome Surface Blending
 *
 * Pure deterministic math (zero Three.js/DOM dependencies) so terrain mesh generation,
 * physics grounding, camera vertical follow, prop placement, and node:test unit tests
 * all share the exact same world elevation surface.
 */

import { WORLD_LIMITS } from '../maps/mapDefinitions';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Deterministic smooth value noise (2D) without allocations */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

/** 3-octave fractional Brownian motion in [-1, 1] */
export function fbm2D(x: number, z: number): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 1.0;
  for (let i = 0; i < 3; i++) {
    sum += (valueNoise2D(x * freq, z * freq) * 2 - 1) * amp;
    freq *= 2.07;
    amp *= 0.48;
  }
  return sum;
}

/** Ridged noise in [0, 1] for craggy mountains and volcanic fissures */
function ridged2D(x: number, z: number): number {
  const n1 = 1 - Math.abs(valueNoise2D(x, z) * 2 - 1);
  const n2 = 1 - Math.abs(valueNoise2D(x * 2.15 + 11.3, z * 2.15 - 7.1) * 2 - 1);
  return n1 * n1 * 0.68 + n2 * n2 * 0.32;
}

/**
 * Centerline Z coordinate of the winding river in Bosque de los Susurros.
 * Passes cleanly through (x = 0, z = 62) so the stone-timber bridge aligns seamlessly.
 */
export function getRiverCenterZ(x: number): number {
  return 62.0 + Math.sin(x * 0.085) * 3.8 + Math.sin(x * 0.035) * 1.4;
}

/**
 * Centerline X coordinate of the winding forest trail from Valdris South Gate (0, 24)
 * across the river bridge (0, 62) to the southern forest crossroads (0, 108).
 */
export function getForestRoadCenterX(z: number): number {
  if (z <= 24) return 0;
  if (z <= 62) {
    const t = (z - 24) / 38;
    return Math.sin(t * Math.PI) * 3.1;
  }
  if (z <= 108) {
    const t = (z - 62) / 46;
    return -Math.sin(t * Math.PI) * 3.4;
  }
  return 0;
}

/**
 * Centerline Z coordinate of the carved mountain ascent switchback trail in Montañas de Hierro
 * winding from the western valley pass (x=55, z=8) up to the summit overlook (x=108, z=20)
 * with a northern spur toward the explorable Iron Mine Cave (x=118, z=-15).
 */
export function getMountainTrailCenterZ(x: number): number {
  const t = clamp((x - 55) / 56, 0, 1);
  return 8.0 + t * 12.5 + Math.sin(t * Math.PI * 1.7) * 5.2;
}

/** Computes region blend weights smoothly across biome borders */
function computeBiomeWeights(x: number, z: number) {
  const b = 8.0; // soft transition band (meters)
  const inCityX = smoothstep(-42 - b, -42 + b, x) * (1 - smoothstep(42 - b, 42 + b, x));
  const inCityZ = 1 - smoothstep(26 - b, 26 + b, z);
  const wCity = inCityX * inCityZ;

  const southBlend = smoothstep(112 - b, 112 + b, z);
  const eastHalf = smoothstep(-b, b, x);
  const wCatacombs = southBlend * (1 - eastHalf);
  const wAbyss = southBlend * eastHalf;

  const midNorth = 1 - southBlend;
  const wMountains = midNorth * smoothstep(42 - b, 42 + b, x) * (1 - wCity);
  const wDesert = midNorth * (1 - smoothstep(-42 - b, -42 + b, x)) * (1 - wCity);
  const wForest = Math.max(0, 1 - wCity - wMountains - wDesert - wCatacombs - wAbyss);

  const total = wCity + wForest + wMountains + wDesert + wCatacombs + wAbyss || 1;
  return {
    city: wCity / total,
    forest: wForest / total,
    mountains: wMountains / total,
    desert: wDesert / total,
    catacombs: wCatacombs / total,
    abyss: wAbyss / total,
  };
}

/** Local plateau mask: returns 1 inside `innerR`, smoothly falling to 0 at `outerR` */
function diskMask(x: number, z: number, cx: number, cz: number, innerR: number, outerR: number): number {
  const d = Math.hypot(x - cx, z - cz);
  return 1 - smoothstep(innerR, outerR, d);
}

/**
 * Continuous 3D world terrain elevation `y` in meters at world coordinates `(x, z)`.
 * Guarantees:
 * - Valdris City plaza (`|x| < 36, z in [-24, 21]`) stays cleanly terraced near `y = 0`
 *   with a gentle royal terrace step toward the Grand Citadel Keep.
 * - Whispering Forest features rolling hills, carved winding riverbed, level clearings
 *   around camps/ruins/portals, and a dramatic terraced waterfall cliff on the west.
 * - Iron Mountains, Ashen Desert, Catacombs, and Abyssal Lands each have signature 3D relief.
 * - Playable world perimeter rises seamlessly into a distant alpine horizon ring.
 */
export function getTerrainHeight(x: number, z: number): number {
  const w = computeBiomeWeights(x, z);

  // 1. Ciudadela de Valdris: level fortified plaza + elevated keep terrace + scenic north foothills
  let hCity = 0;
  // Subtle royal terrace behind the fountain leading up to the Grand Citadel Keep
  const keepTerrace =
    smoothstep(-10.5, -14.5, z) * (1 - smoothstep(13.5, 18.5, Math.abs(x)));
  hCity += keepTerrace * 0.58;
  // Gentle hillside cradle outside north & far side walls so Valdris sits naturally in a valley
  const outsideCityNorth = smoothstep(-27, -38, z);
  hCity += outsideCityNorth * (2.6 + ridged2D(x * 0.055, z * 0.055) * 4.8);

  // 2. Bosque de los Susurros: rolling hills + winding carved river + curved road + waterfall cliff
  let hForest =
    1.15 +
    fbm2D(x * 0.045 + 3.2, z * 0.045 - 1.7) * 1.55 +
    fbm2D(x * 0.11, z * 0.11) * 0.35;
  // Softly flatten along the curved forest trail so travelers move naturally across gentle undulation
  const roadDist = Math.abs(x - getForestRoadCenterX(z));
  const roadFlatten = 1 - smoothstep(2.6, 7.2, roadDist);
  hForest = lerp(hForest, 0.12 + Math.sin(z * 0.09) * 0.08, roadFlatten * 0.88);
  // Carve winding riverbed channel (deep enough for natural wading & waterfall plunge swimming)
  const riverZ = getRiverCenterZ(x);
  const riverDist = Math.abs(z - riverZ);
  const riverChannel = 1 - smoothstep(2.4, 7.0, riverDist);
  // Keep bridge crossing area (|x| < 5.8) smoothly ramped onto embankments
  const bridgeRamp = (1 - smoothstep(4.2, 7.4, Math.abs(x))) * (1 - smoothstep(3.2, 8.2, riverDist));
  hForest = lerp(hForest, -0.96, riverChannel * (1 - bridgeRamp * 0.3));
  // Waterfall plunge pool + sculpted rocky waterfall cliff & grotto recess on the west edge (-38, 62)
  const plungePool = diskMask(x, z, -28.5, 62, 2.2, 6.2);
  hForest = lerp(hForest, -1.18, plungePool * 0.9);
  const waterfallCliff = diskMask(x, z, -40, 62, 4.5, 16.5);
  hForest += waterfallCliff * (5.6 + ridged2D(x * 0.12, z * 0.12) * 2.6);
  // Carve walkable Waterfall Grotto alcove right behind the cascade at (-34.5, 62)
  const grottoFloor = diskMask(x, z, -34.5, 62, 1.8, 3.2);
  hForest = lerp(hForest, 0.28, grottoFloor * 0.92);
  // Level clearings for Goblin Camp, Wolf Den, Ruins, Altar, and Portals
  const forestClearing = Math.max(
    diskMask(x, z, 0, 33.5, 4.5, 10),
    diskMask(x, z, -8.5, 42, 4, 9),
    diskMask(x, z, -24, 45, 5, 11),
    diskMask(x, z, 28, 50, 4.5, 10),
    diskMask(x, z, -22, 82, 6, 13),
    diskMask(x, z, 25, 87, 5, 11),
    diskMask(x, z, -26, 102, 4, 9),
    diskMask(x, z, 26, 102, 4, 9),
  );
  hForest = lerp(hForest, 0.22, forestClearing * 0.82);

  // 3. Montañas de Hierro: stepped alpine ridges, explorable switchback trail, mine cave & summit crags
  let hMtn =
    1.15 +
    ridged2D(x * 0.036, z * 0.036) * 6.4 +
    fbm2D(x * 0.088, z * 0.088) * 1.25;
  // Sculpt dramatic alpine massifs at north peak, southwest cliff wall & eastern ridge
  hMtn += diskMask(x, z, 86, -24, 5, 19) * 5.8;
  hMtn += diskMask(x, z, 134, 34, 6, 23) * 6.2;
  hMtn += diskMask(x, z, 64, -18, 4, 14) * 3.8;
  // Carved walkable switchback mountain trail climbing gently from west pass (0.85m) to east plateau (2.6m)
  const mtnTrailDist = Math.abs(z - getMountainTrailCenterZ(x));
  const mtnTrailMask =
    (1 - smoothstep(2.4, 6.2, mtnTrailDist)) *
    smoothstep(48, 56, x) *
    (1 - smoothstep(106, 115, x));
  const mtnTrailTarget = 0.85 + smoothstep(55, 108, x) * 1.85;
  hMtn = lerp(hMtn, mtnTrailTarget, mtnTrailMask * 0.9);
  // Walkable valley clearings for waypoints, explorable Iron Mine Cave (118, -15..-20), orc camp, chasm bridge, dragon nest
  const mtnFlat = Math.max(
    diskMask(x, z, 55, 8, 7, 15),
    diskMask(x, z, 74, 46, 7, 15),
    diskMask(x, z, 93, 18, 8, 16),
    diskMask(x, z, 118, -13, 6.5, 14),
    diskMask(x, z, 118, -18.5, 6.5, 13),
    diskMask(x, z, 120, 16, 8, 16),
    diskMask(x, z, 118, 52, 6, 14),
  );
  const mtnPlateauTarget = 0.85 + smoothstep(60, 122, x) * 1.25;
  hMtn = lerp(hMtn, mtnPlateauTarget, mtnFlat * 0.88);

  // 4. Desierto de las Cenizas: sweeping wind-sculpted sand dunes + sandstone canyon rims + oasis depression
  const duneWave =
    Math.sin(x * 0.095 + z * 0.045) * 1.35 +
    Math.cos(x * 0.048 - z * 0.085) * 1.2 +
    fbm2D(x * 0.06, z * 0.06) * 0.95;
  let hDesert = 1.45 + duneWave;
  // Sculpted outer sandstone canyon rim walls
  const desertCanyonRim = Math.max(
    diskMask(x, z, -124, -4, 5, 16),
    diskMask(x, z, -126, 72, 6, 18),
  );
  hDesert += desertCanyonRim * (4.6 + ridged2D(x * 0.09, z * 0.09) * 2.2);
  // Sunken emerald oasis lagoon basin (wadeable & swimmable)
  const oasisBasin = Math.max(
    diskMask(x, z, -86, 12, 4.8, 13.8),
    diskMask(x, z, -94, 24, 5.5, 13.2),
  );
  hDesert = lerp(hDesert, -0.74, oasisBasin);
  // Raised sandstone terrace for Buried Sun Temple
  const templeTerrace = diskMask(x, z, -118, 48, 7.5, 16.0);
  hDesert = lerp(hDesert, 1.62, templeTerrace);
  // Gentle entry clearing near Valdris west portal
  const desertEntry = diskMask(x, z, -56, 8, 6, 14);
  hDesert = lerp(hDesert, 0.35, desertEntry * 0.85);

  // 5. Catacumbas Olvidadas: carved subterranean slate floor + stepped Bone Throne dais
  let hCatacombs = -0.18 + fbm2D(x * 0.09, z * 0.09) * 0.22;
  const boneDais = diskMask(x, z, -72, 178, 6.5, 13.5);
  hCatacombs += boneDais * 1.35;
  // Raised cavern rim along outer edges
  const cataRim = Math.max(
    smoothstep(-112, -126, x),
    smoothstep(184, 198, z),
  );
  hCatacombs += cataRim * (3.6 + ridged2D(x * 0.1, z * 0.1) * 3.2);

  // 6. Tierras del Abismo: fractured basalt ridges + sunken magma fissures + Malakor crater
  let hAbyss =
    0.75 +
    ridged2D(x * 0.055 + 4.1, z * 0.055) * 3.1 +
    fbm2D(x * 0.12, z * 0.12) * 0.5;
  // Sunken magma channels flanking the central obsidian causeway
  const lavaLeft = 1 - smoothstep(2.5, 6.5, Math.abs(x - (56 + Math.sin(z * 0.09) * 4)));
  const lavaRight = 1 - smoothstep(2.5, 6.5, Math.abs(x - (98 + Math.cos(z * 0.08) * 4)));
  const lavaMask = Math.max(lavaLeft, lavaRight) * smoothstep(122, 132, z) * (1 - smoothstep(168, 180, z));
  hAbyss = lerp(hAbyss, -0.62, lavaMask * 0.85);
  // Central playable obsidian avenue & Malakor volcanic arena plateau
  const abyssWalkable = Math.max(
    1 - smoothstep(6.5, 13.0, Math.abs(x - 76)),
    diskMask(x, z, 78, 170, 11, 20),
    diskMask(x, z, 44, 120, 6, 14),
  );
  hAbyss = lerp(hAbyss, 0.32, abyssWalkable * 0.86);

  let h =
    hCity * w.city +
    hForest * w.forest +
    hMtn * w.mountains +
    hDesert * w.desert +
    hCatacombs * w.catacombs +
    hAbyss * w.abyss;

  // World perimeter mountain skirt beyond playable bounds so the horizon is never a flat void
  const overX = Math.max(0, Math.abs(x) - (WORLD_LIMITS.maxX - 4));
  const overZMin = Math.max(0, (WORLD_LIMITS.minZ + 4) - z);
  const overZMax = Math.max(0, z - (WORLD_LIMITS.maxZ - 4));
  const rimDist = Math.max(overX, overZMin, overZMax);
  if (rimDist > 0) {
    const rimT = smoothstep(0, 32, rimDist);
    const crag = 0.55 + ridged2D(x * 0.042, z * 0.042) * 1.15;
    h += rimT * 19.5 * crag;
  }

  return Number.isFinite(h) ? h : 0;
}

/**
 * Walkable ground surface elevation at `(x, z)` including bridges over rivers,
 * alpine chasms, and magma fissures so characters walk smoothly over bridge decks.
 */
export function getWalkableGroundHeight(x: number, z: number): number {
  let h = getTerrainHeight(x, z);

  // 1. Whispering Forest arched timber-and-stone river bridge at (0, 62)
  if (Math.abs(x) <= 4.3 && z >= 56.0 && z <= 68.0) {
    const tArch = clamp((z - 62) / 5.5, -1, 1);
    const deckY = 0.34 + Math.cos(tArch * Math.PI * 0.5) * 0.82;
    const blendX = 1 - smoothstep(3.2, 4.3, Math.abs(x));
    const blendZ = 1 - smoothstep(5.0, 6.0, Math.abs(z - 62));
    h = Math.max(h, lerp(h, deckY, blendX * blendZ));
  }

  // 2. Iron Mountains rope suspension bridge at (93, 18)
  if (x >= 84.2 && x <= 101.8 && z >= 15.2 && z <= 20.8) {
    const deckY = getTerrainHeight(93, 18) + 0.42;
    const blendX = 1 - smoothstep(7.4, 8.8, Math.abs(x - 93));
    const blendZ = 1 - smoothstep(2.0, 2.8, Math.abs(z - 18));
    h = Math.max(h, lerp(h, deckY, blendX * blendZ));
  }

  // 3. Abyssal Lands obsidian lava bridge at (76, 145)
  if (x >= 68.0 && x <= 84.0 && z >= 141.4 && z <= 148.6) {
    const deckY = getTerrainHeight(76, 145) + 0.35;
    const blendX = 1 - smoothstep(6.8, 8.0, Math.abs(x - 76));
    const blendZ = 1 - smoothstep(2.8, 3.6, Math.abs(z - 145));
    h = Math.max(h, lerp(h, deckY, blendX * blendZ));
  }

  return Number.isFinite(h) ? h : 0;
}

/** Finite-difference surface unit normal at `(x, z)` */
export function getTerrainNormal(x: number, z: number): { nx: number; ny: number; nz: number } {
  const eps = 0.55;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

/** Returns slope factor in `[0, 1]` where `0` is completely flat and `1` is vertical cliff */
export function getTerrainSlope(x: number, z: number): number {
  const n = getTerrainNormal(x, z);
  return clamp(1 - n.ny, 0, 1);
}

/**
 * Computes rich, natural RGB vertex color (0..1 linear-ish sRGB) for the 3D terrain mesh,
 * blending biome palettes, dirt roads, muddy riverbanks, rock cliffs, snow caps, and ember cracks.
 */
export function getTerrainVertexColor(
  x: number,
  z: number,
  height: number,
): { r: number; g: number; b: number } {
  const w = computeBiomeWeights(x, z);
  const slope = getTerrainSlope(x, z);
  const micro = fbm2D(x * 0.14 + 5.7, z * 0.14 - 3.1) * 0.5 + 0.5;

  // Base biome colors
  // Valdris: warm slate cobblestone inside plaza, lush grass outside walls
  const inPlaza = smoothstep(-37, -33, x) * (1 - smoothstep(33, 37, x)) *
    smoothstep(-27, -23, z) * (1 - smoothstep(20, 24, z));
  const cityR = lerp(0.24, 0.42, inPlaza) + (micro - 0.5) * 0.05;
  const cityG = lerp(0.36, 0.43, inPlaza) + (micro - 0.5) * 0.05;
  const cityB = lerp(0.22, 0.47, inPlaza) + (micro - 0.5) * 0.05;

  // Forest: rich mossy emerald grass + sunlit warm meadow + dirt road + pebbly riverbank
  let fR = lerp(0.18, 0.30, micro);
  let fG = lerp(0.35, 0.48, micro);
  let fB = lerp(0.16, 0.24, micro);
  const roadT = 1 - smoothstep(2.2, 5.0, Math.abs(x - getForestRoadCenterX(z)));
  fR = lerp(fR, 0.44, roadT * 0.85);
  fG = lerp(fG, 0.35, roadT * 0.85);
  fB = lerp(fB, 0.24, roadT * 0.85);
  const riverT = 1 - smoothstep(2.0, 6.2, Math.abs(z - getRiverCenterZ(x)));
  fR = lerp(fR, 0.24, riverT * 0.78);
  fG = lerp(fG, 0.28, riverT * 0.78);
  fB = lerp(fB, 0.27, riverT * 0.78);

  // Mountains: cold alpine granite + crisp snow on upper flats + gravel switchback trail
  const snowT = smoothstep(2.4, 5.6, height) * (1 - smoothstep(0.14, 0.38, slope));
  const mtnTrailVis =
    (1 - smoothstep(2.0, 4.8, Math.abs(z - getMountainTrailCenterZ(x)))) *
    smoothstep(50, 56, x) *
    (1 - smoothstep(106, 114, x));
  let mR = lerp(0.34 + micro * 0.08, 0.83, snowT);
  let mG = lerp(0.38 + micro * 0.08, 0.88, snowT);
  let mB = lerp(0.45 + micro * 0.08, 0.94, snowT);
  mR = lerp(mR, 0.44 + micro * 0.06, mtnTrailVis * 0.82);
  mG = lerp(mG, 0.38 + micro * 0.05, mtnTrailVis * 0.82);
  mB = lerp(mB, 0.31 + micro * 0.04, mtnTrailVis * 0.82);

  // Desert: sunlit ochre sand dunes + lush green oasis rim
  const oasisRim = Math.max(
    diskMask(x, z, -86, 12, 4, 14),
    diskMask(x, z, -94, 24, 5, 13),
  );
  const dR = lerp(0.66 + micro * 0.12, 0.26, oasisRim * 0.72);
  const dG = lerp(0.51 + micro * 0.10, 0.44, oasisRim * 0.72);
  const dB = lerp(0.31 + micro * 0.06, 0.25, oasisRim * 0.72);

  // Catacombs: aged violet-slate flagstone
  const cR = 0.22 + micro * 0.07;
  const cG = 0.19 + micro * 0.06;
  const cB = 0.29 + micro * 0.09;

  // Abyss: charred basalt + glowing crimson fissures in sunken troughs
  const emberT = 1 - smoothstep(-0.55, -0.05, height);
  const aR = lerp(0.21 + micro * 0.05, 0.82, emberT);
  const aG = lerp(0.13 + micro * 0.03, 0.28, emberT);
  const aB = lerp(0.15 + micro * 0.03, 0.12, emberT);

  let r =
    cityR * w.city +
    fR * w.forest +
    mR * w.mountains +
    dR * w.desert +
    cR * w.catacombs +
    aR * w.abyss;
  let g =
    cityG * w.city +
    fG * w.forest +
    mG * w.mountains +
    dG * w.desert +
    cG * w.catacombs +
    aG * w.abyss;
  let b =
    cityB * w.city +
    fB * w.forest +
    mB * w.mountains +
    dB * w.desert +
    cB * w.catacombs +
    aB * w.abyss;

  // Steep cliff rock faces reveal exposed stratified stone automatically
  const cliffRock = smoothstep(0.14, 0.38, slope);
  const rockShade = 0.33 + micro * 0.12;
  r = lerp(r, rockShade * 0.96, cliffRock * 0.78);
  g = lerp(g, rockShade * 0.98, cliffRock * 0.78);
  b = lerp(b, rockShade * 1.06, cliffRock * 0.78);

  // High horizon mountain caps get subtle alpine mist/snow highlight
  const highRimSnow = smoothstep(8.5, 16.5, height);
  r = lerp(r, 0.72, highRimSnow * 0.55);
  g = lerp(g, 0.78, highRimSnow * 0.55);
  b = lerp(b, 0.86, highRimSnow * 0.55);

  return {
    r: clamp(r, 0.05, 0.98),
    g: clamp(g, 0.05, 0.98),
    b: clamp(b, 0.05, 0.98),
  };
}
