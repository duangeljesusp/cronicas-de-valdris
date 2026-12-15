/**
 * Pure Isometric Camera Math & Multi-Touch Gesture Controller
 *
 * Decoupled from Three.js/DOM so every gesture, clamp, rotation wrap,
 * portrait framing offset, and obstacle-occlusion lift is deterministic
 * and unit-testable via `node:test`.
 */

import { WorldObstacle } from '../maps/mapDefinitions';

export interface CameraPoint2D {
  x: number;
  y: number;
}

export interface PinchGestureResult {
  distanceDeltaPx: number;
  zoomDelta: number;
  rotationDeltaRad: number;
  isZooming: boolean;
  isRotating: boolean;
}

export interface CameraOrbitPose {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export const DEFAULT_ISOMETRIC_YAW = Math.PI / 4; // 45° classic isometric diagonal
export const DEFAULT_CAMERA_MIN_ZOOM = 0.55;
export const DEFAULT_CAMERA_MAX_ZOOM = 1.95;
export const DEFAULT_CAMERA_ZOOM = 1.0;

export function clampCameraZoom(
  zoom: number,
  minZoom = DEFAULT_CAMERA_MIN_ZOOM,
  maxZoom = DEFAULT_CAMERA_MAX_ZOOM,
): number {
  const safeMin = Math.max(0.35, Math.min(minZoom, maxZoom - 0.1));
  const safeMax = Math.min(2.6, Math.max(maxZoom, safeMin + 0.1));
  if (!Number.isFinite(zoom)) return DEFAULT_CAMERA_ZOOM;
  return Math.max(safeMin, Math.min(safeMax, zoom));
}

export function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes smooth pinch-to-zoom and optional two-finger twist rotation deltas
 * from two consecutive two-finger pointer frames.
 */
export function computePinchGesture(
  prevA: CameraPoint2D,
  prevB: CameraPoint2D,
  currA: CameraPoint2D,
  currB: CameraPoint2D,
  options?: {
    zoomSensitivity?: number;
    rotationDeadzoneRad?: number;
    allowRotation?: boolean;
  },
): PinchGestureResult {
  const zoomSens = options?.zoomSensitivity ?? 0.0052;
  const rotDeadzone = options?.rotationDeadzoneRad ?? 0.012;
  const allowRotation = options?.allowRotation ?? true;

  const prevDx = prevB.x - prevA.x;
  const prevDy = prevB.y - prevA.y;
  const currDx = currB.x - currA.x;
  const currDy = currB.y - currA.y;

  const prevDist = Math.hypot(prevDx, prevDy);
  const currDist = Math.hypot(currDx, currDy);
  const distanceDeltaPx = currDist - prevDist;

  // Apply gentle deadzone only for micro-jitter (< 1.2px) so pinch feels silky smooth
  const isZooming = Math.abs(distanceDeltaPx) >= 1.2;
  const zoomDelta = isZooming ? distanceDeltaPx * zoomSens : 0;

  let rotationDeltaRad = 0;
  let isRotating = false;
  if (allowRotation && prevDist > 24 && currDist > 24) {
    const prevAngle = Math.atan2(prevDy, prevDx);
    const currAngle = Math.atan2(currDy, currDx);
    const rawDelta = normalizeAngleRad(currAngle - prevAngle);
    // Reject sudden jumps > 0.6 rad (pointer ID reorder)
    if (Math.abs(rawDelta) >= rotDeadzone && Math.abs(rawDelta) < 0.6) {
      rotationDeltaRad = rawDelta;
      isRotating = true;
    }
  }

  return {
    distanceDeltaPx,
    zoomDelta,
    rotationDeltaRad,
    isZooming,
    isRotating,
  };
}

/**
 * Checks whether any tall static obstacle lies directly between the hero and
 * the isometric camera eye, returning a smooth [0..1] occlusion factor so the
 * camera can elevate cleanly and keep the character visible.
 */
export function computeCameraOcclusionFactor(
  heroX: number,
  heroZ: number,
  camX: number,
  camZ: number,
  obstacles: readonly WorldObstacle[],
): number {
  const segX = camX - heroX;
  const segZ = camZ - heroZ;
  const segLenSq = segX * segX + segZ * segZ;
  if (segLenSq < 0.01) return 0;

  let maxOcclusion = 0;
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    // Only large structures/buildings/walls/pillars (radius >= 1.5m) can visually block the hero
    if (ob.radius < 1.5) continue;

    // Project obstacle center onto segment [hero -> camera]
    const tRaw = ((ob.x - heroX) * segX + (ob.z - heroZ) * segZ) / segLenSq;
    // Ignore obstacles behind hero or far behind camera
    if (tRaw <= 0.06 || tRaw >= 0.92) continue;

    const closestX = heroX + segX * tRaw;
    const closestZ = heroZ + segZ * tRaw;
    const perpDist = Math.hypot(ob.x - closestX, ob.z - closestZ);
    const hitRadius = ob.radius + 0.85;
    if (perpDist < hitRadius) {
      const strength = Math.max(0, Math.min(1, 1 - perpDist / hitRadius));
      if (strength > maxOcclusion) maxOcclusion = strength;
    }
  }
  return maxOcclusion;
}

/**
 * Computes organic directional camera look-ahead from hero horizontal velocity
 * so exploring hills, trails, and combat arenas reveals more of the path ahead.
 */
export function computeVelocityLookAhead(
  vx: number,
  vz: number,
  maxLead = 1.65,
  scale = 0.24,
): { leadX: number; leadZ: number } {
  if (!Number.isFinite(vx) || !Number.isFinite(vz)) {
    return { leadX: 0, leadZ: 0 };
  }
  const speed = Math.hypot(vx, vz);
  if (speed < 0.25) return { leadX: 0, leadZ: 0 };
  const leadDist = Math.min(maxLead, speed * scale);
  return {
    leadX: (vx / speed) * leadDist,
    leadZ: (vz / speed) * leadDist,
  };
}

/**
 * Computes world-space camera eye & look target for the isometric orthographic camera.
 * Supports smooth vertical tracking (`lookY`) across 3D hills, bridges, and terraces.
 * On narrow portrait mobile viewports, applies a gentle downward screen framing shift
 * so the character's head & upper body stay well below the top HUD and well above
 * the bottom touch controls.
 */
export function computeIsometricCameraPose(params: {
  lookX: number;
  lookY?: number;
  lookZ: number;
  yawOffsetRad: number;
  occlusionFactor: number;
  indoorBlend?: number;
  shakeX?: number;
  shakeZ?: number;
  isPortraitMobile?: boolean;
}): CameraOrbitPose {
  const {
    lookX,
    lookY = 0,
    lookZ,
    yawOffsetRad,
    occlusionFactor,
    indoorBlend = 0,
    shakeX = 0,
    shakeZ = 0,
    isPortraitMobile = false,
  } = params;

  const yaw = DEFAULT_ISOMETRIC_YAW + yawOffsetRad;
  // Base horizontal radius = hypot(19, 19) ≈ 26.87m
  const baseRadius = 26.87;
  const baseHeight = 22.5;

  // When a building/wall sits between camera and hero, elevate pitch slightly
  // and tighten horizontal distance so the camera looks cleanly over the roof/wall.
  // When inside an explorable interior (castle keep hall or cave), pull smoothly closer
  // and lower elevation so the interior architecture and hero read clearly.
  const occ = Math.max(0, Math.min(1, occlusionFactor));
  const indoor = Math.max(0, Math.min(1, indoorBlend));
  const radius = baseRadius * (1 - occ * 0.24) * (1 - indoor * 0.22);
  const height = Math.max(14.0, baseHeight + occ * 8.5 - indoor * 3.8);

  const dirX = Math.cos(yaw);
  const dirZ = Math.sin(yaw);

  // On portrait phones, bias the look target slightly toward the camera ground plane
  // (+0.35m in lookY) so the hero stands right in the open golden center band.
  const baseGroundY = Number.isFinite(lookY) ? lookY : 0;
  const targetY = baseGroundY + (isPortraitMobile ? 1.15 : 1.0);

  return {
    camX: lookX + dirX * radius + shakeX,
    camY: baseGroundY + height,
    camZ: lookZ + dirZ * radius + shakeZ,
    lookX: lookX + shakeX * 0.5,
    lookY: targetY,
    lookZ: lookZ + shakeZ * 0.5,
  };
}
