import * as THREE from 'three';

function eulerTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][],
): THREE.QuaternionKeyframeTrack {
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const values: number[] = [];
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function posTrack(
  boneName: string,
  times: number[],
  positions: [number, number, number][],
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  const track = new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
  track.setInterpolation(THREE.InterpolateSmooth);
  return track;
}

export interface SharedHumanoidClipLibrary {
  idle: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  run: THREE.AnimationClip;
  attack: THREE.AnimationClip;
  defend: THREE.AnimationClip;
  skill: THREE.AnimationClip;
  hit: THREE.AnimationClip;
  celebrate: THREE.AnimationClip;
  jump: THREE.AnimationClip;
  die: THREE.AnimationClip;
}

let cachedClips: SharedHumanoidClipLibrary | null = null;

/**
 * Shared keyframed skeletal AnimationClips for ValdrisHumanoidRig_v2.
 * Reused across all 10 hero classes via Three.js AnimationMixer retargeting.
 */
export function getSharedHumanoidClips(): SharedHumanoidClipLibrary {
  if (cachedClips) return cachedClips;

  // 1. Heroic breathing idle with subtle natural head scan & weight shift
  const idle = new THREE.AnimationClip('idle', 3.2, [
    posTrack('Pelvis', [0, 1.6, 3.2], [[0, 0.96, 0], [0, 0.978, 0], [0, 0.96, 0]]),
    eulerTrack('Spine', [0, 1.6, 3.2], [[0.02, 0.0, 0], [-0.025, 0.03, 0], [0.02, 0.0, 0]]),
    eulerTrack('Head', [0, 1.1, 2.2, 3.2], [[0.02, -0.06, 0], [-0.02, 0.08, 0.02], [0.01, -0.04, -0.02], [0.02, -0.06, 0]]),
    eulerTrack('LeftUpperArm', [0, 1.6, 3.2], [[-0.08, 0, -0.14], [-0.04, 0, -0.18], [-0.08, 0, -0.14]]),
    eulerTrack('LeftForearm', [0, 1.6, 3.2], [[-0.24, 0, 0], [-0.28, 0, 0], [-0.24, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 1.6, 3.2], [[-0.14, 0, 0.14], [-0.1, 0, 0.18], [-0.14, 0, 0.14]]),
    eulerTrack('RightForearm', [0, 1.6, 3.2], [[-0.3, 0, 0], [-0.34, 0, 0], [-0.3, 0, 0]]),
    eulerTrack('LeftHip', [0, 1.6, 3.2], [[-0.03, 0, -0.04], [-0.02, 0, -0.04], [-0.03, 0, -0.04]]),
    eulerTrack('RightHip', [0, 1.6, 3.2], [[0.03, 0, 0.04], [0.02, 0, 0.04], [0.03, 0, 0.04]]),
    eulerTrack('LeftShin', [0, 3.2], [[0.04, 0, 0], [0.04, 0, 0]]),
    eulerTrack('RightShin', [0, 3.2], [[0.04, 0, 0], [0.04, 0, 0]]),
  ]);

  // 2. Natural anatomical Walk cycle with knee flexion & opposite arm counter-swing
  const walk = new THREE.AnimationClip('walk', 0.96, [
    posTrack('Pelvis', [0, 0.24, 0.48, 0.72, 0.96], [
      [0, 0.94, 0], [0, 0.99, 0], [0, 0.94, 0], [0, 0.99, 0], [0, 0.94, 0],
    ]),
    eulerTrack('Pelvis', [0, 0.48, 0.96], [[0, 0.08, 0.02], [0, -0.08, -0.02], [0, 0.08, 0.02]]),
    eulerTrack('Spine', [0, 0.48, 0.96], [[0.06, -0.08, 0], [0.06, 0.08, 0], [0.06, -0.08, 0]]),
    eulerTrack('LeftHip', [0, 0.24, 0.48, 0.72, 0.96], [
      [-0.42, 0, -0.03], [0.02, 0, -0.03], [0.38, 0, -0.03], [-0.12, 0, -0.03], [-0.42, 0, -0.03],
    ]),
    eulerTrack('LeftShin', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.08, 0, 0], [0.16, 0, 0], [0.22, 0, 0], [0.68, 0, 0], [0.08, 0, 0],
    ]),
    eulerTrack('RightHip', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.38, 0, 0.03], [-0.12, 0, 0.03], [-0.42, 0, 0.03], [0.02, 0, 0.03], [0.38, 0, 0.03],
    ]),
    eulerTrack('RightShin', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.22, 0, 0], [0.68, 0, 0], [0.08, 0, 0], [0.16, 0, 0], [0.22, 0, 0],
    ]),
    eulerTrack('LeftUpperArm', [0, 0.48, 0.96], [[0.34, 0, -0.14], [-0.36, 0, -0.14], [0.34, 0, -0.14]]),
    eulerTrack('LeftForearm', [0, 0.48, 0.96], [[-0.28, 0, 0], [-0.48, 0, 0], [-0.28, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 0.48, 0.96], [[-0.36, 0, 0.14], [0.32, 0, 0.14], [-0.36, 0, 0.14]]),
    eulerTrack('RightForearm', [0, 0.48, 0.96], [[-0.48, 0, 0], [-0.28, 0, 0], [-0.48, 0, 0]]),
  ]);

  // 3. Energetic Run cycle with forward athletic lean
  const run = new THREE.AnimationClip('run', 0.62, [
    posTrack('Pelvis', [0, 0.155, 0.31, 0.465, 0.62], [
      [0, 0.91, 0], [0, 1.02, 0], [0, 0.91, 0], [0, 1.02, 0], [0, 0.91, 0],
    ]),
    eulerTrack('Spine', [0, 0.31, 0.62], [[0.2, -0.14, 0], [0.2, 0.14, 0], [0.2, -0.14, 0]]),
    eulerTrack('LeftHip', [0, 0.155, 0.31, 0.465, 0.62], [
      [-0.78, 0, -0.02], [0.04, 0, -0.02], [0.68, 0, -0.02], [-0.3, 0, -0.02], [-0.78, 0, -0.02],
    ]),
    eulerTrack('LeftShin', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.24, 0, 0], [0.42, 0, 0], [0.55, 0, 0], [1.18, 0, 0], [0.24, 0, 0],
    ]),
    eulerTrack('RightHip', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.68, 0, 0.02], [-0.3, 0, 0.02], [-0.78, 0, 0.02], [0.04, 0, 0.02], [0.68, 0, 0.02],
    ]),
    eulerTrack('RightShin', [0, 0.155, 0.31, 0.465, 0.62], [
      [0.55, 0, 0], [1.18, 0, 0], [0.24, 0, 0], [0.42, 0, 0], [0.55, 0, 0],
    ]),
    eulerTrack('LeftUpperArm', [0, 0.31, 0.62], [[0.62, 0, -0.18], [-0.72, 0, -0.18], [0.62, 0, -0.18]]),
    eulerTrack('LeftForearm', [0, 0.31, 0.62], [[-0.95, 0, 0], [-1.15, 0, 0], [-0.95, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 0.31, 0.62], [[-0.72, 0, 0.18], [0.62, 0, 0.18], [-0.72, 0, 0.18]]),
    eulerTrack('RightForearm', [0, 0.31, 0.62], [[-1.15, 0, 0], [-0.95, 0, 0], [-1.15, 0, 0]]),
  ]);

  // 4. Dynamic Heroic Attack Slash / Cast Swing
  const attack = new THREE.AnimationClip('attack', 0.68, [
    eulerTrack('Spine', [0, 0.18, 0.36, 0.68], [
      [0.02, -0.38, 0], [-0.08, -0.58, 0], [0.16, 0.52, 0], [0.02, 0, 0],
    ]),
    eulerTrack('RightUpperArm', [0, 0.18, 0.36, 0.68], [
      [-0.2, 0, 0.16], [-2.15, 0.35, 0.45], [0.45, -0.45, -0.22], [-0.14, 0, 0.14],
    ]),
    eulerTrack('RightForearm', [0, 0.18, 0.36, 0.68], [
      [-0.35, 0, 0], [-0.65, 0, 0], [-0.15, 0, 0], [-0.3, 0, 0],
    ]),
    eulerTrack('LeftUpperArm', [0, 0.18, 0.36, 0.68], [
      [-0.25, 0, -0.18], [-0.95, 0.35, -0.35], [-0.35, -0.25, -0.45], [-0.08, 0, -0.14],
    ]),
    eulerTrack('LeftHip', [0, 0.28, 0.68], [[-0.04, 0, -0.04], [-0.34, 0, -0.04], [-0.03, 0, -0.04]]),
    eulerTrack('RightHip', [0, 0.28, 0.68], [[0.04, 0, 0.04], [0.28, 0, 0.04], [0.03, 0, 0.04]]),
  ]);

  // 5. Dramatic Skill Channel & Burst Release
  const skill = new THREE.AnimationClip('skill', 1.05, [
    posTrack('Pelvis', [0, 0.35, 0.62, 1.05], [[0, 0.96, 0], [0, 0.88, 0], [0, 1.08, 0], [0, 0.96, 0]]),
    eulerTrack('Spine', [0, 0.35, 0.62, 1.05], [[0, 0, 0], [-0.2, 0, 0], [0.24, 0, 0], [0, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 0.35, 0.62, 1.05], [
      [-0.14, 0, 0.14], [-2.55, 0, 0.38], [-0.95, 0, 0.12], [-0.14, 0, 0.14],
    ]),
    eulerTrack('LeftUpperArm', [0, 0.35, 0.62, 1.05], [
      [-0.08, 0, -0.14], [-2.35, 0, -0.38], [-0.95, 0, -0.12], [-0.08, 0, -0.14],
    ]),
    eulerTrack('Head', [0, 0.35, 0.65, 1.05], [[0, 0, 0], [-0.24, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
  ]);

  // 6. Victory Celebrate (weapon salute raised overhead)
  const celebrate = new THREE.AnimationClip('celebrate', 1.35, [
    posTrack('Pelvis', [0, 0.32, 0.68, 1.02, 1.35], [
      [0, 0.96, 0], [0, 1.08, 0], [0, 0.96, 0], [0, 1.04, 0], [0, 0.96, 0],
    ]),
    eulerTrack('Spine', [0, 0.4, 0.95, 1.35], [[0, 0, 0], [-0.14, 0.12, 0], [-0.1, -0.12, 0], [0, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 0.35, 0.95, 1.35], [
      [-0.14, 0, 0.14], [-2.68, 0, 0.25], [-2.52, 0, 0.42], [-0.14, 0, 0.14],
    ]),
    eulerTrack('LeftUpperArm', [0, 0.35, 0.95, 1.35], [
      [-0.08, 0, -0.14], [-1.85, 0, -0.52], [-1.65, 0, -0.4], [-0.08, 0, -0.14],
    ]),
    eulerTrack('Head', [0, 0.35, 0.95, 1.35], [[0, 0, 0], [-0.18, 0, 0], [-0.1, 0.08, 0], [0, 0, 0]]),
  ]);

  // 7. Athletic Jump
  const jump = new THREE.AnimationClip('jump', 0.85, [
    posTrack('Pelvis', [0, 0.18, 0.44, 0.7, 0.85], [
      [0, 0.96, 0], [0, 0.78, 0], [0, 1.48, 0], [0, 0.84, 0], [0, 0.96, 0],
    ]),
    eulerTrack('LeftHip', [0, 0.18, 0.44, 0.7, 0.85], [
      [0, 0, 0], [-0.45, 0, 0], [-0.65, 0, 0], [-0.32, 0, 0], [0, 0, 0],
    ]),
    eulerTrack('LeftShin', [0, 0.18, 0.44, 0.7, 0.85], [
      [0.05, 0, 0], [0.78, 0, 0], [1.05, 0, 0], [0.6, 0, 0], [0.05, 0, 0],
    ]),
    eulerTrack('RightHip', [0, 0.18, 0.44, 0.7, 0.85], [
      [0, 0, 0], [-0.45, 0, 0], [-0.32, 0, 0], [-0.32, 0, 0], [0, 0, 0],
    ]),
    eulerTrack('RightShin', [0, 0.18, 0.44, 0.7, 0.85], [
      [0.05, 0, 0], [0.78, 0, 0], [0.55, 0, 0], [0.6, 0, 0], [0.05, 0, 0],
    ]),
    eulerTrack('RightUpperArm', [0, 0.44, 0.85], [[-0.14, 0, 0.14], [-1.75, 0, 0.48], [-0.14, 0, 0.14]]),
    eulerTrack('LeftUpperArm', [0, 0.44, 0.85], [[-0.08, 0, -0.14], [-1.75, 0, -0.48], [-0.08, 0, -0.14]]),
  ]);

  // 8. Defend / Guard Stance
  const defend = new THREE.AnimationClip('defend', 1.4, [
    posTrack('Pelvis', [0, 0.7, 1.4], [[0, 0.91, 0], [0, 0.93, 0], [0, 0.91, 0]]),
    eulerTrack('Spine', [0, 0.7, 1.4], [[0.14, 0.25, 0], [0.12, 0.28, 0], [0.14, 0.25, 0]]),
    eulerTrack('LeftUpperArm', [0, 1.4], [[-1.15, 0.55, -0.32], [-1.15, 0.55, -0.32]]),
    eulerTrack('LeftForearm', [0, 1.4], [[-0.9, 0, 0], [-0.9, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 1.4], [[-0.45, -0.2, 0.35], [-0.45, -0.2, 0.35]]),
  ]);

  // 9. Recoil / Hit Impact
  const hit = new THREE.AnimationClip('hit', 0.65, [
    eulerTrack('Spine', [0, 0.18, 0.65], [[0, 0, 0], [-0.34, -0.22, 0.1], [0, 0, 0]]),
    eulerTrack('Head', [0, 0.18, 0.65], [[0, 0, 0], [-0.28, 0.15, 0], [0, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 0.2, 0.65], [[-0.14, 0, 0.14], [0.32, 0, 0.55], [-0.14, 0, 0.14]]),
  ]);

  // 10. Defeat Collapse
  const die = new THREE.AnimationClip('die', 0.9, [
    posTrack('Pelvis', [0, 0.45, 0.9], [[0, 0.96, 0], [0, 0.56, -0.12], [0, 0.18, -0.45]]),
    eulerTrack('Pelvis', [0, 0.45, 0.9], [[0, 0, 0], [-0.65, 0, 0], [-1.45, 0, 0]]),
    eulerTrack('RightUpperArm', [0, 0.9], [[-0.14, 0, 0.14], [-0.8, 0, 0.95]]),
    eulerTrack('LeftUpperArm', [0, 0.9], [[-0.08, 0, -0.14], [-0.8, 0, -0.95]]),
  ]);

  cachedClips = { idle, walk, run, attack, defend, skill, hit, celebrate, jump, die };
  return cachedClips;
}
