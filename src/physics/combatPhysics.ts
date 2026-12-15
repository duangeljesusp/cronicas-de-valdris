import { RegionId } from '../maps/mapDefinitions';

export type TerrainSurfaceMaterial =
  | 'cobblestone'
  | 'grass'
  | 'dirt_road'
  | 'wood_bridge'
  | 'water_shallow'
  | 'snow_rock'
  | 'ash_sand'
  | 'crypt_stone'
  | 'obsidian';

export type AcousticSpaceId = 'open_field' | 'citadel_courtyard' | 'catacomb_hall' | 'volcanic_cavern';

export interface TerrainSurfaceSample {
  material: TerrainSurfaceMaterial;
  groundFriction: number;
  acousticSpace: AcousticSpaceId;
  /** Subtle wetness/echo factor (0..1) used by audio reverb and footstep splash */
  reverbWet: number;
}

export interface KinematicBody3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  massKg: number;
  grounded: boolean;
}

export interface BallisticProjectile3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  active: boolean;
}

export interface ClothSpringState {
  angle: number;
  angularVelocity: number;
}

export const WORLD_GRAVITY_MPS2 = 24.0;

/**
 * Pure, deterministic terrain surface & acoustic space sampler.
 * Used simultaneously by realistic physics friction, landing impacts, and surface-aware spatial audio.
 */
export function sampleTerrainSurface(
  x: number,
  z: number,
  regionId: RegionId,
): TerrainSurfaceSample {
  switch (regionId) {
    case 'valdris_city': {
      // Fountain pool rim vs stone courtyard
      const distPlaza = Math.hypot(x, z);
      if (distPlaza < 4.4) {
        return {
          material: 'water_shallow',
          groundFriction: 7.5,
          acousticSpace: 'citadel_courtyard',
          reverbWet: 0.28,
        };
      }
      return {
        material: 'cobblestone',
        groundFriction: 11.5,
        acousticSpace: 'citadel_courtyard',
        reverbWet: 0.24,
      };
    }

    case 'whispering_forest': {
      // Wooden bridge crossing the forest river around z = 62..68, |x| < 5.5
      if (z >= 60.5 && z <= 69.5) {
        if (Math.abs(x) <= 5.2) {
          return {
            material: 'wood_bridge',
            groundFriction: 10.5,
            acousticSpace: 'open_field',
            reverbWet: 0.14,
          };
        }
        return {
          material: 'water_shallow',
          groundFriction: 7.2,
          acousticSpace: 'open_field',
          reverbWet: 0.18,
        };
      }
      if (Math.abs(x) <= 4.4) {
        return {
          material: 'dirt_road',
          groundFriction: 10.0,
          acousticSpace: 'open_field',
          reverbWet: 0.1,
        };
      }
      return {
        material: 'grass',
        groundFriction: 9.2,
        acousticSpace: 'open_field',
        reverbWet: 0.08,
      };
    }

    case 'iron_mountains':
      return {
        material: 'snow_rock',
        groundFriction: 8.4,
        acousticSpace: 'open_field',
        reverbWet: 0.22,
      };

    case 'ashen_desert': {
      // Oasis pool near (-94, 24)
      if (Math.hypot(x + 94, z - 24) < 7.2) {
        return {
          material: 'water_shallow',
          groundFriction: 7.0,
          acousticSpace: 'open_field',
          reverbWet: 0.16,
        };
      }
      return {
        material: 'ash_sand',
        groundFriction: 8.0,
        acousticSpace: 'open_field',
        reverbWet: 0.09,
      };
    }

    case 'forgotten_catacombs':
      return {
        material: 'crypt_stone',
        groundFriction: 11.8,
        acousticSpace: 'catacomb_hall',
        reverbWet: 0.46,
      };

    case 'abyssal_lands':
      return {
        material: 'obsidian',
        groundFriction: 10.8,
        acousticSpace: 'volcanic_cavern',
        reverbWet: 0.34,
      };

    default:
      return {
        material: 'grass',
        groundFriction: 9.5,
        acousticSpace: 'open_field',
        reverbWet: 0.1,
      };
  }
}

/**
 * Applies a physically scaled impulse (dv = impulse / mass) to a 3D body.
 */
export function applyImpactImpulse(
  body: KinematicBody3D,
  dirX: number,
  dirZ: number,
  horizontalImpulseNs: number,
  verticalLaunchNs = 0,
): void {
  const len = Math.hypot(dirX, dirZ) || 1;
  const invMass = 1 / Math.max(20, body.massKg);
  body.vx += (dirX / len) * horizontalImpulseNs * invMass;
  body.vz += (dirZ / len) * horizontalImpulseNs * invMass;
  if (verticalLaunchNs > 0) {
    body.vy = Math.max(body.vy, verticalLaunchNs * invMass);
    if (body.vy > 0.25) {
      body.grounded = false;
    }
  }
}

/**
 * Semi-implicit Euler 3D physics step for knockback, gravity, landing bounce, and surface friction.
 * Returns `{ landed, impactSpeed }` so callers can emit realistic landing thuds & dust VFX.
 */
export function stepKinematicBody3D(
  body: KinematicBody3D,
  dt: number,
  surface: TerrainSurfaceSample,
  resolveXZ?: (nx: number, nz: number) => { x: number; z: number },
  groundY = 0,
): { landed: boolean; impactSpeed: number } {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  let landed = false;
  let impactSpeed = 0;

  // Vertical gravity & 3D terrain ground contact
  if (!body.grounded || body.y > groundY + 0.01 || body.vy > 0) {
    body.vy -= WORLD_GRAVITY_MPS2 * safeDt;
    body.y += body.vy * safeDt;
    if (body.y <= groundY) {
      impactSpeed = Math.abs(body.vy);
      body.y = groundY;
      if (impactSpeed > 4.2) {
        // Subtle heavy-landing micro-rebound
        body.vy = impactSpeed * 0.12;
        body.grounded = false;
      } else {
        body.vy = 0;
        body.grounded = true;
      }
      if (impactSpeed > 1.8) {
        landed = true;
      }
    }
  } else {
    // Keep grounded entities cleanly seated on sloping terrain
    body.y = groundY;
  }

  // Horizontal integration + collision slide
  if (Math.hypot(body.vx, body.vz) > 0.03) {
    const nextX = body.x + body.vx * safeDt;
    const nextZ = body.z + body.vz * safeDt;
    if (resolveXZ) {
      const resolved = resolveXZ(nextX, nextZ);
      body.x = resolved.x;
      body.z = resolved.z;
    } else {
      body.x = nextX;
      body.z = nextZ;
    }

    // Air drag is lower than ground friction
    const dampingRate = body.grounded ? surface.groundFriction : 2.8;
    const damp = Math.exp(-dampingRate * safeDt);
    body.vx *= damp;
    body.vz *= damp;
    if (Math.hypot(body.vx, body.vz) < 0.04) {
      body.vx = 0;
      body.vz = 0;
    }
  }

  return { landed, impactSpeed };
}

/**
 * Computes an initial 3D ballistic velocity vector so a projectile arches naturally under gravity
 * and lands precisely at the target point.
 */
export function createBallisticProjectile(
  originX: number,
  originY: number,
  originZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  horizontalSpeed: number,
  gravity = 9.8,
): BallisticProjectile3D {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const horizDist = Math.max(0.1, Math.hypot(dx, dz));
  const speed = Math.max(4, horizontalSpeed);
  const flightTime = horizDist / speed;
  const vx = (dx / horizDist) * speed;
  const vz = (dz / horizDist) * speed;
  const vy = (targetY - originY + 0.5 * gravity * flightTime * flightTime) / Math.max(0.08, flightTime);
  return {
    x: originX,
    y: originY,
    z: originZ,
    vx,
    vy,
    vz,
    gravity,
    active: true,
  };
}

export function stepBallisticProjectile(
  proj: BallisticProjectile3D,
  dt: number,
  groundY = 0,
): { hitGround: boolean } {
  if (!proj.active) return { hitGround: false };
  const safeDt = Math.max(0, Math.min(0.05, dt));
  proj.vy -= proj.gravity * safeDt;
  proj.x += proj.vx * safeDt;
  proj.y += proj.vy * safeDt;
  proj.z += proj.vz * safeDt;
  if (proj.y <= groundY + 0.08) {
    proj.y = groundY + 0.08;
    proj.active = false;
    return { hitGround: true };
  }
  return { hitGround: false };
}

/**
 * Second-order spring-damper solver for realistic cape & wing airflow sway.
 */
export function stepClothSpring(
  state: ClothSpringState,
  targetAngle: number,
  dt: number,
  stiffness = 46,
  damping = 8.5,
): number {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const accel = (targetAngle - state.angle) * stiffness - state.angularVelocity * damping;
  state.angularVelocity += accel * safeDt;
  state.angle += state.angularVelocity * safeDt;
  return state.angle;
}
