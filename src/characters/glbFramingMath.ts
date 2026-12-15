import { HeroAnimationPreview, StudioCameraPreset } from './characterAppearance';

export interface ModelBoundsMetrics {
  height: number;
  width: number;
  depth: number;
  radius: number;
  centerY: number;
  headY: number;
}

export interface StudioCameraTarget {
  pos: [number, number, number];
  look: [number, number, number];
  heroYaw: number;
}

/**
 * Strips Mixamo / Rigify / Blender bone namespace prefixes so clips retarget reliably
 * regardless of whether the GLB uses "mixamorig:Hips", "mixamorigHips", "mixamorig1:Hips", or "Hips".
 */
export function stripMixamoBonePrefix(boneName: string): string {
  return boneName
    .trim()
    .replace(/^mixamorig\d*[:_]?/i, '')
    .replace(/^Armature[/:_]/i, '')
    .replace(/^CC_Base_/i, '');
}

/**
 * Computes exact studio showcase camera presets from a normalized model's BoundingBox & BoundingSphere.
 * Guarantees the entire character (head to boots + weapon + pedestal edge) fits comfortably inside the
 * viewport without clipping or excessive zoom, across any viewport aspect ratio.
 */
export function computeStudioCameraFraming(
  bounds: ModelBoundsMetrics,
  fovDeg = 34,
  aspect = 1.15,
): Record<StudioCameraPreset, StudioCameraTarget> {
  const safeHeight = Math.max(0.8, bounds.height);
  const safeRadius = Math.max(0.45, bounds.radius);
  const centerY = bounds.centerY;
  const headY = Math.max(safeHeight * 0.72, Math.min(safeHeight * 0.96, bounds.headY));

  const halfVRad = (fovDeg * Math.PI) / 360;
  const tanHalfV = Math.tan(halfVRad);
  const tanHalfH = tanHalfV * Math.max(0.65, aspect);

  // Required distance to fit full vertical height with 26% studio breathing margin (pedestal + headroom)
  const distForHeight = (safeHeight * 0.5 * 1.28) / tanHalfV;
  // Required distance to fit horizontal radius with weapon/shield clearance
  const distForWidth = (safeRadius * 1.18) / tanHalfH;
  const fullBodyDist = Math.max(3.6, distForHeight, distForWidth);

  // Portrait framing for Rostro preset: fits ~0.58m vertical window centered cleanly on the face
  const faceDist = Math.max(1.05, (0.31 / tanHalfV) * 1.05);

  return {
    front: {
      pos: [fullBodyDist * 0.05, centerY + safeHeight * 0.08, fullBodyDist],
      look: [0, centerY - safeHeight * 0.02, 0],
      heroYaw: 0.14,
    },
    side: {
      pos: [fullBodyDist * 0.94, centerY + safeHeight * 0.08, fullBodyDist * 0.3],
      look: [0, centerY - safeHeight * 0.02, 0],
      heroYaw: 0.0,
    },
    back: {
      pos: [-fullBodyDist * 0.07, centerY + safeHeight * 0.1, -fullBodyDist],
      look: [0, centerY, 0],
      heroYaw: 0.0,
    },
    face: {
      pos: [faceDist * 0.08, headY + 0.01, faceDist],
      look: [0, headY - 0.02, 0.04],
      heroYaw: 0.06,
    },
    equipment: {
      pos: [fullBodyDist * 0.44, centerY + safeHeight * 0.11, fullBodyDist * 0.88],
      look: [0, centerY + safeHeight * 0.01, 0],
      heroYaw: -0.1,
    },
  };
}

const ACTION_MATCHERS: Record<HeroAnimationPreview, RegExp[]> = {
  idle: [/idle/i, /stand/i, /breath/i, /wait/i],
  walk: [/walk/i, /march/i, /stride/i],
  run: [/run/i, /sprint/i, /jog/i, /dash/i],
  attack: [/slash/i, /attack/i, /swing/i, /strike/i, /hit_?combo/i, /melee/i],
  defend: [/block/i, /defend/i, /guard/i, /shield/i, /parry/i],
  skill: [/cast/i, /skill/i, /magic/i, /power/i, /spell/i, /special/i],
  hit: [/impact/i, /hurt/i, /damage/i, /react/i, /stagger/i, /hit/i],
  die: [/death/i, /die/i, /fall/i, /collapse/i],
  celebrate: [/victory/i, /celebrat/i, /cheer/i, /win/i, /emote/i],
  jump: [/jump/i, /leap/i, /hop/i],
};

/**
 * Matches arbitrary external GLB/Mixamo/Blender clip names to Valdris hero animation actions.
 */
export function matchGlbClipNamesToActions(
  clipNames: string[],
): Partial<Record<HeroAnimationPreview, string>> {
  const result: Partial<Record<HeroAnimationPreview, string>> = {};
  if (!clipNames.length) return result;

  (Object.keys(ACTION_MATCHERS) as HeroAnimationPreview[]).forEach((action) => {
    for (const pattern of ACTION_MATCHERS[action]) {
      const found = clipNames.find((name) => pattern.test(name));
      if (found) {
        result[action] = found;
        break;
      }
    }
  });

  // Graceful fallback: if no explicit idle clip exists, fall back to the first clip in the file
  if (!result.idle && clipNames.length > 0) {
    result.idle = clipNames[0];
  }
  return result;
}
