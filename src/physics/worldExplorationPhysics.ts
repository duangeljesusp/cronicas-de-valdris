/**
 * Pure 3D World Exploration, Climbable Rock Colliders, Slope Physics,
 * Jump/Fall Inertia, Water Interaction & Indoor Space Detection.
 *
 * Zero Three.js/DOM dependencies so gameplay physics, 3D rock placement,
 * camera indoor adaptation, and `node:test` unit suites share one source of truth.
 */

import { RegionId } from '../maps/mapDefinitions';
import {
  getRiverCenterZ,
  getTerrainHeight,
  getTerrainNormal,
  getWalkableGroundHeight,
} from '../world/terrainHeightfield';

export type ClimbableShape = 'rock_dome' | 'plateau' | 'stairs';

export interface ClimbableSurface {
  id: string;
  regionId: RegionId;
  shape: ClimbableShape;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  /** Height added above local terrain baseY (or absolute elevation if `absoluteTopY` is set) */
  heightAboveTerrain: number;
  /** Optional explicit absolute Y for architectural floors/ramparts */
  absoluteTopY?: number;
  /** For `stairs`: start elevation (relative or absolute) at `startZ` ramping linearly to `topY` at `endZ` */
  stairsStartZ?: number;
  stairsEndZ?: number;
  stairsStartY?: number;
  /** Visual seed for procedural multi-faceted rock mesh */
  rockSeed?: number;
  /** Optional tint hex for rock material variation */
  rockTintHex?: number;
}

/**
 * Authoritative catalog of climbable 3D boulders, stepping-stone mountain ledges,
 * castle rampart stairs, throne dais, and desert/abyssal mesas across all 6 regions.
 * Both `regionBuilders.ts` (3D meshes) and `worldExplorationPhysics.ts` (solid colliders)
 * read from this exact array so visuals and physics align to the centimeter.
 */
export const WORLD_CLIMBABLE_SURFACES: ClimbableSurface[] = [
  // === 1. CIUDADELA DE VALDRIS: Explorable Citadel Keep Interior, Throne Dais, Rampart Stairs & Courtyard Boulder ===
  {
    id: 'valdris_keep_stairs',
    regionId: 'valdris_city',
    shape: 'stairs',
    x: 0,
    z: -12.6,
    radiusX: 3.4,
    radiusZ: 2.0,
    heightAboveTerrain: 0.72,
    absoluteTopY: 0.72,
    stairsStartZ: -10.6,
    stairsEndZ: -14.4,
    stairsStartY: 0.04,
  },
  {
    id: 'valdris_keep_hall_floor',
    regionId: 'valdris_city',
    shape: 'plateau',
    x: 0,
    z: -19.0,
    radiusX: 6.4,
    radiusZ: 5.2,
    heightAboveTerrain: 0.72,
    absoluteTopY: 0.72,
  },
  {
    id: 'valdris_throne_dais',
    regionId: 'valdris_city',
    shape: 'plateau',
    x: 0,
    z: -22.8,
    radiusX: 2.8,
    radiusZ: 1.7,
    heightAboveTerrain: 1.32,
    absoluteTopY: 1.32,
  },
  {
    id: 'valdris_rampart_stairs',
    regionId: 'valdris_city',
    shape: 'stairs',
    x: 13.6,
    z: 17.6,
    radiusX: 1.6,
    radiusZ: 3.6,
    heightAboveTerrain: 3.35,
    absoluteTopY: 3.35,
    stairsStartZ: 14.0,
    stairsEndZ: 21.0,
    stairsStartY: 0.05,
  },
  {
    id: 'valdris_rampart_walkway',
    regionId: 'valdris_city',
    shape: 'plateau',
    x: 17.2,
    z: 21.8,
    radiusX: 5.2,
    radiusZ: 1.5,
    heightAboveTerrain: 3.35,
    absoluteTopY: 3.35,
  },
  {
    id: 'valdris_garden_boulder',
    regionId: 'valdris_city',
    shape: 'rock_dome',
    x: -22.5,
    z: 13.5,
    radiusX: 2.0,
    radiusZ: 1.8,
    heightAboveTerrain: 0.92,
    rockSeed: 101,
    rockTintHex: 0x6b7280,
  },

  // === 2. BOSQUE DE LOS SUSURROS: Stepping-Stone Mossy Boulders, River Rocks & Waterfall Cliff Ledges ===
  {
    id: 'forest_step_rock_1',
    regionId: 'whispering_forest',
    shape: 'rock_dome',
    x: 7.4,
    z: 40.5,
    radiusX: 2.1,
    radiusZ: 1.9,
    heightAboveTerrain: 0.78,
    rockSeed: 201,
    rockTintHex: 0x566b59,
  },
  {
    id: 'forest_step_rock_2',
    regionId: 'whispering_forest',
    shape: 'rock_dome',
    x: 10.9,
    z: 42.3,
    radiusX: 2.2,
    radiusZ: 2.0,
    heightAboveTerrain: 1.52,
    rockSeed: 202,
    rockTintHex: 0x4f6454,
  },
  {
    id: 'forest_step_rock_3',
    regionId: 'whispering_forest',
    shape: 'plateau',
    x: 14.7,
    z: 44.4,
    radiusX: 2.7,
    radiusZ: 2.5,
    heightAboveTerrain: 2.25,
    rockSeed: 203,
    rockTintHex: 0x4b5f51,
  },
  {
    id: 'forest_river_boulder_1',
    regionId: 'whispering_forest',
    shape: 'rock_dome',
    x: -9.0,
    z: 58.6,
    radiusX: 2.0,
    radiusZ: 1.8,
    heightAboveTerrain: 0.95,
    rockSeed: 204,
    rockTintHex: 0x52635b,
  },
  {
    id: 'forest_river_boulder_2',
    regionId: 'whispering_forest',
    shape: 'rock_dome',
    x: -12.6,
    z: 61.5,
    radiusX: 2.2,
    radiusZ: 2.0,
    heightAboveTerrain: 1.48,
    rockSeed: 205,
    rockTintHex: 0x475953,
  },
  {
    id: 'forest_waterfall_ledge_1',
    regionId: 'whispering_forest',
    shape: 'rock_dome',
    x: -26.5,
    z: 58.0,
    radiusX: 2.5,
    radiusZ: 2.3,
    heightAboveTerrain: 1.35,
    rockSeed: 206,
    rockTintHex: 0x495b52,
  },
  {
    id: 'forest_waterfall_ledge_2',
    regionId: 'whispering_forest',
    shape: 'plateau',
    x: -30.5,
    z: 61.0,
    radiusX: 2.9,
    radiusZ: 2.6,
    heightAboveTerrain: 2.35,
    rockSeed: 207,
    rockTintHex: 0x42544e,
  },
  {
    id: 'forest_ruin_pedestal',
    regionId: 'whispering_forest',
    shape: 'plateau',
    x: -22.5,
    z: 81.8,
    radiusX: 2.6,
    radiusZ: 2.4,
    heightAboveTerrain: 1.02,
    rockSeed: 208,
    rockTintHex: 0x5b695e,
  },

  // === 3. MONTAÑAS DE HIERRO: Climbable Switchback Crags, Alpine Stepping Stones & Summit Lookout ===
  {
    id: 'mtn_step_rock_1',
    regionId: 'iron_mountains',
    shape: 'rock_dome',
    x: 63.5,
    z: 9.8,
    radiusX: 2.3,
    radiusZ: 2.1,
    heightAboveTerrain: 0.85,
    rockSeed: 301,
    rockTintHex: 0x64748b,
  },
  {
    id: 'mtn_step_rock_2',
    regionId: 'iron_mountains',
    shape: 'rock_dome',
    x: 67.4,
    z: 12.2,
    radiusX: 2.5,
    radiusZ: 2.2,
    heightAboveTerrain: 1.65,
    rockSeed: 302,
    rockTintHex: 0x5c6b7e,
  },
  {
    id: 'mtn_step_rock_3',
    regionId: 'iron_mountains',
    shape: 'plateau',
    x: 71.8,
    z: 14.9,
    radiusX: 3.1,
    radiusZ: 2.8,
    heightAboveTerrain: 2.55,
    rockSeed: 303,
    rockTintHex: 0x536274,
  },
  {
    id: 'mtn_ridge_step_1',
    regionId: 'iron_mountains',
    shape: 'rock_dome',
    x: 103.5,
    z: 18.2,
    radiusX: 2.4,
    radiusZ: 2.2,
    heightAboveTerrain: 0.95,
    rockSeed: 304,
    rockTintHex: 0x6b7c92,
  },
  {
    id: 'mtn_summit_plateau',
    regionId: 'iron_mountains',
    shape: 'plateau',
    x: 108.5,
    z: 20.5,
    radiusX: 4.4,
    radiusZ: 3.9,
    heightAboveTerrain: 1.95,
    rockSeed: 305,
    rockTintHex: 0x73859c,
  },
  {
    id: 'mtn_mine_ledge',
    regionId: 'iron_mountains',
    shape: 'plateau',
    x: 118.0,
    z: -8.5,
    radiusX: 3.0,
    radiusZ: 2.4,
    heightAboveTerrain: 0.8,
    rockSeed: 306,
    rockTintHex: 0x5a6573,
  },

  // === 4. DESIERTO DE LAS CENIZAS: Climbable Sandstone Mesas & Oasis Overlook ===
  {
    id: 'desert_mesa_1',
    regionId: 'ashen_desert',
    shape: 'rock_dome',
    x: -64.0,
    z: 12.5,
    radiusX: 2.6,
    radiusZ: 2.3,
    heightAboveTerrain: 0.92,
    rockSeed: 401,
    rockTintHex: 0xb88450,
  },
  {
    id: 'desert_mesa_2',
    regionId: 'ashen_desert',
    shape: 'plateau',
    x: -68.6,
    z: 16.0,
    radiusX: 3.3,
    radiusZ: 2.9,
    heightAboveTerrain: 1.85,
    rockSeed: 402,
    rockTintHex: 0xa77242,
  },
  {
    id: 'desert_oasis_boulder',
    regionId: 'ashen_desert',
    shape: 'rock_dome',
    x: -81.5,
    z: 14.5,
    radiusX: 2.2,
    radiusZ: 2.0,
    heightAboveTerrain: 0.88,
    rockSeed: 403,
    rockTintHex: 0xb58654,
  },
  {
    id: 'desert_temple_step',
    regionId: 'ashen_desert',
    shape: 'plateau',
    x: -111.5,
    z: 48.0,
    radiusX: 3.5,
    radiusZ: 3.2,
    heightAboveTerrain: 0.95,
    rockSeed: 404,
    rockTintHex: 0xc2935d,
  },

  // === 5. CATACUMBAS OLVIDADAS: Crypt Rubble Steps & Raised Bone Sanctuary ===
  {
    id: 'cata_rubble_1',
    regionId: 'forgotten_catacombs',
    shape: 'rock_dome',
    x: -64.5,
    z: 141.5,
    radiusX: 2.2,
    radiusZ: 2.0,
    heightAboveTerrain: 0.9,
    rockSeed: 501,
    rockTintHex: 0x4b4860,
  },
  {
    id: 'cata_rubble_2',
    regionId: 'forgotten_catacombs',
    shape: 'plateau',
    x: -68.0,
    z: 145.0,
    radiusX: 2.6,
    radiusZ: 2.4,
    heightAboveTerrain: 1.72,
    rockSeed: 502,
    rockTintHex: 0x3f3c54,
  },

  // === 6. TIERRAS DEL ABISMO: Volcanic Basalt Stepping Outcrops ===
  {
    id: 'abyss_basalt_1',
    regionId: 'abyssal_lands',
    shape: 'rock_dome',
    x: 65.5,
    z: 129.0,
    radiusX: 2.4,
    radiusZ: 2.2,
    heightAboveTerrain: 0.96,
    rockSeed: 601,
    rockTintHex: 0x38282b,
  },
  {
    id: 'abyss_basalt_2',
    regionId: 'abyssal_lands',
    shape: 'plateau',
    x: 69.8,
    z: 132.8,
    radiusX: 2.9,
    radiusZ: 2.7,
    heightAboveTerrain: 1.92,
    rockSeed: 602,
    rockTintHex: 0x2d1f23,
  },
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Evaluates the walkable top elevation of a single climbable 3D rock/platform/staircase
 * at `(x, z)`, or returns `null` if `(x, z)` lies outside its horizontal footprint.
 */
export function getClimbableSurfaceTopY(
  surface: ClimbableSurface,
  x: number,
  z: number,
): number | null {
  const dx = x - surface.x;
  const dz = z - surface.z;

  if (surface.shape === 'stairs') {
    if (Math.abs(dx) > surface.radiusX || Math.abs(dz) > surface.radiusZ) {
      return null;
    }
    const startZ = surface.stairsStartZ ?? surface.z - surface.radiusZ;
    const endZ = surface.stairsEndZ ?? surface.z + surface.radiusZ;
    const span = endZ - startZ;
    const t = Math.abs(span) > 0.01 ? clamp((z - startZ) / span, 0, 1) : 1;
    const startY = surface.stairsStartY ?? getTerrainHeight(surface.x, startZ);
    const endY = surface.absoluteTopY ?? getTerrainHeight(surface.x, surface.z) + surface.heightAboveTerrain;
    return startY + (endY - startY) * t;
  }

  // Elliptical rock_dome / plateau footprint
  const nx = dx / Math.max(0.25, surface.radiusX);
  const nz = dz / Math.max(0.25, surface.radiusZ);
  const distSq = nx * nx + nz * nz;
  if (distSq > 1.0) return null;

  const baseY = getTerrainHeight(surface.x, surface.z);
  const fullTopY = surface.absoluteTopY ?? baseY + surface.heightAboveTerrain;
  const r = Math.sqrt(distSq);

  if (surface.shape === 'plateau') {
    // Broad flat walkable top across 78% of radius with natural rounded rock shoulder
    if (r <= 0.78) return fullTopY;
    const edgeT = (r - 0.78) / 0.22;
    return fullTopY - edgeT * edgeT * Math.min(0.45, surface.heightAboveTerrain * 0.28);
  }

  // `rock_dome`: gently domed solid boulder top that stays flat enough to stand firmly on
  const domeDrop = r * r * Math.min(0.32, surface.heightAboveTerrain * 0.24);
  return fullTopY - domeDrop;
}

export type IndoorZoneId = 'none' | 'valdris_keep' | 'iron_mine_cave' | 'forest_grotto';

export interface WorldSupportSample {
  supportY: number;
  onClimbableId: string | null;
  surfaceKind: 'terrain' | 'bridge' | 'rock' | 'stairs' | 'plateau';
  isIndoor: boolean;
  indoorZone: IndoorZoneId;
}

/** Detects whether `(x, z)` is inside an explorable castle hall or natural mountain/forest cave */
export function detectIndoorZone(x: number, z: number): IndoorZoneId {
  // Valdris Grand Citadel Throne Hall interior
  if (Math.abs(x) <= 6.8 && z >= -24.5 && z <= -13.2) {
    return 'valdris_keep';
  }
  // Iron Mountains Mine Cave tunnel entrance & interior cavern
  if (Math.hypot(x - 118, z + 15) <= 6.2) {
    return 'iron_mine_cave';
  }
  // Whispering Forest Waterfall Grotto
  if (Math.hypot(x + 34.5, z - 62) <= 4.6) {
    return 'forest_grotto';
  }
  return 'none';
}

/**
 * Samples the highest valid solid support elevation beneath an actor at `(x, z, actorY)`.
 * Allows stepping up low rocks/stairs (`<= stepUpHeight`) and landing cleanly on tall
 * rocks once jumped above their top cap, without teleporting upward through tall rock walls.
 */
export function sampleWorldSupportHeight(
  x: number,
  z: number,
  actorY: number,
  stepUpHeight = 0.68,
  surfaces: readonly ClimbableSurface[] = WORLD_CLIMBABLE_SURFACES,
): WorldSupportSample {
  const terrainY = getTerrainHeight(x, z);
  const walkableY = getWalkableGroundHeight(x, z);
  let bestY = walkableY;
  let onClimbableId: string | null = null;
  let surfaceKind: WorldSupportSample['surfaceKind'] =
    walkableY > terrainY + 0.12 ? 'bridge' : 'terrain';

  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    const topY = getClimbableSurfaceTopY(s, x, z);
    if (topY === null) continue;
    // Actor can step onto surface if within stepUpHeight OR already above it (jumping/falling onto it)
    if (topY <= actorY + stepUpHeight && topY > bestY) {
      bestY = topY;
      onClimbableId = s.id;
      surfaceKind = s.shape === 'stairs' ? 'stairs' : s.shape === 'plateau' ? 'plateau' : 'rock';
    }
  }

  const indoorZone = detectIndoorZone(x, z);
  return {
    supportY: Number.isFinite(bestY) ? bestY : 0,
    onClimbableId,
    surfaceKind,
    isIndoor: indoorZone !== 'none',
    indoorZone,
  };
}

/**
 * Resolves horizontal side collisions against tall climbable rocks & plateaus.
 * If the actor's elevation `actorY + stepUpHeight` is BELOW the rock's top cap,
 * the rock acts as a solid horizontal barrier (preventing walking through rock faces).
 * If the actor jumped high enough (or stepped from a neighboring rock), no horizontal
 * push occurs so they land smoothly on top!
 */
export function resolveClimbableSideCollisions(
  x: number,
  z: number,
  actorY: number,
  actorRadius = 0.58,
  stepUpHeight = 0.68,
  surfaces: readonly ClimbableSurface[] = WORLD_CLIMBABLE_SURFACES,
): { x: number; z: number; blocked: boolean } {
  let outX = x;
  let outZ = z;
  let blocked = false;

  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (s.shape === 'stairs') continue; // stairs are always enterable from bottom/top
    const baseY = getTerrainHeight(s.x, s.z);
    const capY = s.absoluteTopY ?? baseY + s.heightAboveTerrain;
    // If actor is already high enough to step/land on top, do not block horizontally
    if (actorY + stepUpHeight >= capY) continue;

    const effRx = s.radiusX + actorRadius * 0.72;
    const effRz = s.radiusZ + actorRadius * 0.72;
    const dx = outX - s.x;
    const dz = outZ - s.z;
    const nx = dx / effRx;
    const nz = dz / effRz;
    const dSq = nx * nx + nz * nz;
    if (dSq < 1.0) {
      blocked = true;
      const d = Math.sqrt(dSq);
      if (d < 0.0001) {
        outZ = s.z + effRz;
      } else {
        outX = s.x + (nx / d) * effRx;
        outZ = s.z + (nz / d) * effRz;
      }
    }
  }

  return { x: outX, z: outZ, blocked };
}

export interface SlopePhysicsResult {
  slopeDeg: number;
  speedMultiplier: number;
  canClimb: boolean;
  slideVx: number;
  slideVz: number;
}

/**
 * Evaluates terrain slope walkability, uphill speed attenuation, and steep cliff sliding (> 44°).
 */
export function computeSlopePhysics(
  x: number,
  z: number,
  moveDirX: number,
  moveDirZ: number,
  maxClimbableDeg = 44,
): SlopePhysicsResult {
  const n = getTerrainNormal(x, z);
  const slopeRad = Math.acos(clamp(n.ny, -1, 1));
  const slopeDeg = (slopeRad * 180) / Math.PI;

  // Dot product of horizontal movement with horizontal surface normal:
  // negative means moving UPHILL (against downhill normal), positive means moving DOWNHILL
  const horizNormalLen = Math.hypot(n.nx, n.nz);
  const moveLen = Math.hypot(moveDirX, moveDirZ);
  let uphillFactor = 0;
  if (horizNormalLen > 0.001 && moveLen > 0.001) {
    const dot = (moveDirX / moveLen) * (n.nx / horizNormalLen) + (moveDirZ / moveLen) * (n.nz / horizNormalLen);
    uphillFactor = -dot; // +1 = directly uphill, -1 = directly downhill
  }

  if (slopeDeg > maxClimbableDeg) {
    // Unwalkable cliff face: prevent uphill climb and slide naturally downhill
    const slideStrength = Math.min(8.5, ((slopeDeg - maxClimbableDeg) / 22) * 5.8 + 1.8);
    const slideVx = horizNormalLen > 0.001 ? (n.nx / horizNormalLen) * slideStrength : 0;
    const slideVz = horizNormalLen > 0.001 ? (n.nz / horizNormalLen) * slideStrength : 0;
    return {
      slopeDeg,
      speedMultiplier: uphillFactor > 0.15 ? 0.12 : 0.85,
      canClimb: uphillFactor <= 0.15,
      slideVx,
      slideVz,
    };
  }

  // Walkable hills & mountain switchbacks
  let speedMultiplier = 1.0;
  if (uphillFactor > 0.1 && slopeDeg > 10) {
    const steepT = clamp((slopeDeg - 10) / (maxClimbableDeg - 10), 0, 1);
    speedMultiplier = 1.0 - steepT * 0.42 * uphillFactor;
  } else if (uphillFactor < -0.1 && slopeDeg > 12) {
    speedMultiplier = 1.0 + Math.min(0.08, (slopeDeg / 45) * 0.08);
  }

  return {
    slopeDeg,
    speedMultiplier: clamp(speedMultiplier, 0.52, 1.08),
    canClimb: true,
    slideVx: 0,
    slideVz: 0,
  };
}

export interface WaterInteractionState {
  inWater: boolean;
  waterLevelY: number;
  depth: number;
  isSwimming: boolean;
  dragMultiplier: number;
}

/**
 * Samples natural water bodies across the world (Whispering Forest winding river,
 * waterfall plunge pool, and Ashen Desert emerald oasis lagoons) for wading/splash/swim physics.
 */
export function sampleWaterState(x: number, z: number, actorY: number): WaterInteractionState {
  // 1. Whispering Forest winding river (x in [-44..44], z near getRiverCenterZ(x))
  if (x >= -44 && x <= 44 && z >= 50 && z <= 74) {
    const riverZ = getRiverCenterZ(x);
    const dist = Math.abs(z - riverZ);
    const waterLevelY = -0.12;
    // Note: if standing up on the arched bridge (actorY > 0.2), NOT in water!
    if (dist < 4.5 && actorY < waterLevelY - 0.04) {
      const depth = Math.max(0, waterLevelY - actorY);
      return {
        inWater: true,
        waterLevelY,
        depth,
        isSwimming: depth >= 0.72,
        dragMultiplier: depth >= 0.72 ? 0.58 : 0.74,
      };
    }
  }

  // 2. Ashen Desert sunken emerald oasis pools
  const oasisDist1 = Math.hypot(x + 86, z - 12);
  const oasisDist2 = Math.hypot(x + 94, z - 24);
  if (oasisDist1 < 7.2 || oasisDist2 < 6.8) {
    const waterLevelY = -0.14;
    if (actorY < waterLevelY - 0.04) {
      const depth = Math.max(0, waterLevelY - actorY);
      return {
        inWater: true,
        waterLevelY,
        depth,
        isSwimming: depth >= 0.72,
        dragMultiplier: depth >= 0.72 ? 0.58 : 0.76,
      };
    }
  }

  return {
    inWater: false,
    waterLevelY: -99,
    depth: 0,
    isSwimming: false,
    dragMultiplier: 1.0,
  };
}

export interface ExplorationPlayerBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  fallStartY: number;
  onClimbableId: string | null;
  inWater: boolean;
  isSwimming: boolean;
  isSliding: boolean;
  slopeDeg: number;
}

export interface ExplorationStepInput {
  wishDirX: number;
  wishDirZ: number;
  wishMagnitude: number; // 0..1
  maxMoveSpeed: number;
  jumpRequested: boolean;
  resolveWorld2D: (nx: number, nz: number) => { x: number; z: number };
}

export interface ExplorationStepOutput {
  jumped: boolean;
  landed: boolean;
  fallHeight: number;
  impactSpeed: number;
  enteredWater: boolean;
  support: WorldSupportSample;
  water: WaterInteractionState;
}

export const PLAYER_JUMP_VELOCITY = 8.4; // Apex ~1.64m under g=21.5m/s² — reaches 1.1m..1.5m boulders cleanly!
export const EXPLORATION_GRAVITY = 21.5;

/**
 * Integrates one physics step for the player with natural inertia (acceleration/deceleration),
 * coyote-time jump, climbable 3D rock landing, steep-slope sliding, water drag, and landing impact.
 */
export function stepPlayerExplorationBody(
  body: ExplorationPlayerBody,
  input: ExplorationStepInput,
  dt: number,
  surfaces: readonly ClimbableSurface[] = WORLD_CLIMBABLE_SURFACES,
): ExplorationStepOutput {
  const safeDt = Math.max(0.001, Math.min(dt, 0.05));
  const wasGrounded = body.grounded;
  const wasInWater = body.inWater;

  if (input.jumpRequested) {
    body.jumpBufferTimer = 0.14;
  } else {
    body.jumpBufferTimer = Math.max(0, body.jumpBufferTimer - safeDt);
  }

  if (body.grounded) {
    body.coyoteTimer = 0.12;
  } else {
    body.coyoteTimer = Math.max(0, body.coyoteTimer - safeDt);
  }

  // Evaluate slope & water at current position
  const slope = computeSlopePhysics(body.x, body.z, input.wishDirX, input.wishDirZ);
  body.slopeDeg = slope.slopeDeg;
  const currentWater = sampleWaterState(body.x, body.z, body.y);

  // Target horizontal velocity with slope & water modulation
  const effectiveMaxSpeed =
    input.maxMoveSpeed *
    (body.onClimbableId ? 1.0 : slope.speedMultiplier) *
    currentWater.dragMultiplier;
  const targetVx = input.wishDirX * effectiveMaxSpeed * clamp(input.wishMagnitude, 0, 1);
  const targetVz = input.wishDirZ * effectiveMaxSpeed * clamp(input.wishMagnitude, 0, 1);

  // Smooth physical acceleration & deceleration (inertia)
  const hasInput = input.wishMagnitude > 0.04;
  const accelRate = body.grounded ? (hasInput ? 26.0 : 18.0) : hasInput ? 9.5 : 3.5;
  const blend = 1 - Math.exp(-accelRate * safeDt);
  body.vx += (targetVx - body.vx) * blend;
  body.vz += (targetVz - body.vz) * blend;

  // Apply downhill slide on unwalkable cliff slopes (> 44°) when on natural terrain
  body.isSliding = !body.onClimbableId && body.grounded && !slope.canClimb && slope.slopeDeg > 44;
  if (body.isSliding) {
    body.vx += slope.slideVx * safeDt * 2.8;
    body.vz += slope.slideVz * safeDt * 2.8;
  }

  // Execute buffered jump with coyote time (cannot jump up an unwalkable sheer cliff wall)
  let jumped = false;
  if (body.jumpBufferTimer > 0 && (body.coyoteTimer > 0 || currentWater.isSwimming)) {
    body.vy = currentWater.isSwimming ? PLAYER_JUMP_VELOCITY * 0.78 : PLAYER_JUMP_VELOCITY;
    body.grounded = false;
    body.coyoteTimer = 0;
    body.jumpBufferTimer = 0;
    body.fallStartY = body.y;
    jumped = true;
  }

  // Horizontal integration + 2D world bounds/buildings + 3D tall-rock side wall collisions
  const proposedX = body.x + body.vx * safeDt;
  const proposedZ = body.z + body.vz * safeDt;
  const world2D = input.resolveWorld2D(proposedX, proposedZ);
  const rockRes = resolveClimbableSideCollisions(world2D.x, world2D.z, body.y, 0.56, 0.68, surfaces);
  body.x = rockRes.x;
  body.z = rockRes.z;
  if (rockRes.blocked) {
    // Damp velocity slightly against rock wall instead of vibrating
    body.vx *= 0.45;
    body.vz *= 0.45;
  }

  // Vertical gravity & water buoyancy
  if (!body.grounded) {
    const g = currentWater.isSwimming ? EXPLORATION_GRAVITY * 0.35 : EXPLORATION_GRAVITY;
    body.vy -= g * safeDt;
    if (currentWater.isSwimming && body.vy < -2.2) {
      body.vy = -2.2; // gentle water terminal velocity
    }
    body.y += body.vy * safeDt;
    if (body.y > body.fallStartY) {
      body.fallStartY = body.y;
    }
  }

  // Sample solid support surface (terrain + bridges + climbable 3D rocks/stairs/plateaus)
  const support = sampleWorldSupportHeight(body.x, body.z, body.y, 0.68, surfaces);
  let landed = false;
  let fallHeight = 0;
  let impactSpeed = 0;

  if (body.vy <= 0 && body.y <= support.supportY + 0.08) {
    if (!wasGrounded) {
      landed = true;
      impactSpeed = Math.abs(body.vy);
      fallHeight = Math.max(0, body.fallStartY - support.supportY);
    }
    body.y = support.supportY;
    body.vy = 0;
    body.grounded = true;
    body.onClimbableId = support.onClimbableId;
    body.fallStartY = support.supportY;
  } else if (wasGrounded && !jumped) {
    // Stepped gently down a slope or dropped off a high rock ledge?
    const dropGap = body.y - support.supportY;
    if (dropGap <= 0.42 && dropGap >= -0.68) {
      // Smoothly follow walkable downhill slope or staircase step-down
      body.y = support.supportY;
      body.vy = 0;
      body.grounded = true;
      body.onClimbableId = support.onClimbableId;
      body.fallStartY = support.supportY;
    } else if (dropGap > 0.42) {
      // Walked off a tall boulder or cliff edge -> begin natural freefall!
      body.grounded = false;
      body.onClimbableId = null;
      body.fallStartY = body.y;
    }
  }

  // Anti-stuck floor safety net: never allow falling below base terrain
  const hardFloor = getWalkableGroundHeight(body.x, body.z);
  if (body.y < hardFloor - 0.05) {
    body.y = hardFloor;
    body.vy = 0;
    body.grounded = true;
  }

  const water = sampleWaterState(body.x, body.z, body.y);
  body.inWater = water.inWater;
  body.isSwimming = water.isSwimming;

  return {
    jumped,
    landed,
    fallHeight,
    impactSpeed,
    enteredWater: !wasInWater && water.inWater,
    support,
    water,
  };
}
