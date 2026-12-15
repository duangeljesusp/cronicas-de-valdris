import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { HeroAnimationPreview } from './characterAppearance';
import {
  matchGlbClipNamesToActions,
  ModelBoundsMetrics,
  stripMixamoBonePrefix,
} from './glbFramingMath';
import { MIXAMO_ANIMATION_BUNDLE_URL } from './modelAssetRegistry';

export interface MixamoClipTrackJson {
  bone: string;
  prop: 'quaternion' | 'hipsDeltaY';
  times: number[];
  values: number[];
}

export interface MixamoClipJson {
  duration: number;
  tracks: MixamoClipTrackJson[];
}

export type MixamoClipLibraryJson = Record<string, MixamoClipJson>;

export interface LoadedGlbTemplate {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  triangleCount: number;
  boneCount: number;
  meshNames: string[];
}

export interface GlbCharacterStats {
  url: string;
  sourceLabel: string;
  isCustomUpload: boolean;
  triangleCount: number;
  boneCount: number;
  clipCount: number;
  heightMeters: number;
  meshNames: string[];
}

import { CombatActionStyle } from '../combat/combatEvents';
import { CharacterClassId } from '../classes/classDefinitions';
import { HeroLocomotionState } from '../combat/combatStateMachine';

export interface GlbLocomotionBlend {
  idle: number;
  walk: number;
  run: number;
  timeScale: number;
  locomotionState?: HeroLocomotionState;
}

export interface GlbCombatOverlayParams {
  style: CombatActionStyle | null;
  progress: number; // 0..1 across active combat action
  classId?: CharacterClassId;
  leanX?: number; // forward/back lean in radians
  bankZ?: number; // turning tilt in radians
  hurtIntensity?: number; // 0..1 hit recoil
  isBlocking?: boolean;
  isStaggered?: boolean;
  isBraking?: boolean;
  isRecovering?: boolean;
  isMounted?: boolean;
  locomotionState?: HeroLocomotionState;
}

export interface GlbRigInstance {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<HeroAnimationPreview, THREE.AnimationAction>>;
  bounds: ModelBoundsMetrics;
  stats: GlbCharacterStats;
  rightHandBone: THREE.Object3D | null;
  leftHandBone: THREE.Object3D | null;
  spineBackBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
  playAction: (action: HeroAnimationPreview, fadeSeconds?: number) => void;
  setLocomotionBlend: (blend: GlbLocomotionBlend, dt?: number) => void;
  triggerOneShot: (
    action: HeroAnimationPreview,
    durationHintSec?: number,
    fadeSeconds?: number,
    loopSustained?: boolean,
  ) => void;
  clearOneShot: (fadeSeconds?: number) => void;
  applyCombatOverlay: (params: GlbCombatOverlayParams) => void;
  getActiveAction: () => HeroAnimationPreview;
  setHelmetVisible: (visible: boolean) => void;
  setEmissiveFlash: (hex: number, intensity: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface InstantiateGlbOptions {
  targetHeight?: number;
  role: 'hero' | 'monster';
  classOrMonsterId: string;
  sourceLabel: string;
  isCustomUpload?: boolean;
  castShadow?: boolean;
}

let sharedLoader: GLTFLoader | null = null;
let ktx2Loader: KTX2Loader | null = null;
let globalAnisotropyCap = 4;
const templateCache = new Map<string, Promise<LoadedGlbTemplate>>();
let clipLibraryPromise: Promise<MixamoClipLibraryJson | null> | null = null;

// Real live active animation counter for diagnostics telemetry
const activeAnimationRegistry = new Map<number, number>();
let animRegistrySerial = 0;

export function getActiveAnimationCount(): number {
  let total = 0;
  for (const count of activeAnimationRegistry.values()) {
    total += count;
  }
  return total;
}

export function setGlbAnisotropyCap(cap: number): void {
  globalAnisotropyCap = Math.max(1, Math.min(8, Math.round(cap)));
}

export function configureGlbLoaderRenderer(renderer: THREE.WebGLRenderer): void {
  const loader = getSharedGltfLoader();
  if (!ktx2Loader) {
    try {
      ktx2Loader = new KTX2Loader();
      ktx2Loader.setTranscoderPath('https://unpkg.com/three@0.175.0/examples/jsm/libs/basis/');
      ktx2Loader.detectSupport(renderer);
      loader.setKTX2Loader(ktx2Loader);
    } catch {
      ktx2Loader = null;
    }
  }
}

function getSharedGltfLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;
  const loader = new GLTFLoader();
  try {
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    loader.setDRACOLoader(draco);
  } catch {
    // Draco optional if models are uncompressed GLB
  }
  try {
    loader.setMeshoptDecoder(MeshoptDecoder);
  } catch {
    // Meshopt optional
  }
  sharedLoader = loader;
  return loader;
}

export function loadMixamoClipLibrary(): Promise<MixamoClipLibraryJson | null> {
  if (clipLibraryPromise) return clipLibraryPromise;
  clipLibraryPromise = fetch(MIXAMO_ANIMATION_BUNDLE_URL)
    .then((res) => {
      if (!res.ok) return null;
      return res.json() as Promise<MixamoClipLibraryJson>;
    })
    .catch(() => null);
  return clipLibraryPromise;
}

function summarizeSceneStats(scene: THREE.Object3D): {
  triangleCount: number;
  boneCount: number;
  meshNames: string[];
} {
  let triangleCount = 0;
  let boneCount = 0;
  const meshNames: string[] = [];
  scene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) boneCount += 1;
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.name) meshNames.push(mesh.name);
      const geo = mesh.geometry;
      if (geo) {
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (geo.attributes.position) {
          triangleCount += Math.floor(geo.attributes.position.count / 3);
        }
      }
    }
  });
  return { triangleCount, boneCount, meshNames };
}

function parseTemplateFromGltf(url: string, gltf: GLTF): LoadedGlbTemplate {
  const { triangleCount, boneCount, meshNames } = summarizeSceneStats(gltf.scene);
  return {
    url,
    scene: gltf.scene,
    animations: gltf.animations ?? [],
    triangleCount,
    boneCount,
    meshNames,
  };
}

export function loadGlbTemplate(url: string): Promise<LoadedGlbTemplate> {
  const existing = templateCache.get(url);
  if (existing) return existing;

  const loader = getSharedGltfLoader();
  const promise = loader.loadAsync(url).then((gltf) => parseTemplateFromGltf(url, gltf));
  templateCache.set(url, promise);
  promise.catch(() => {
    templateCache.delete(url);
  });
  return promise;
}

export function loadGlbTemplateFromBuffer(
  cacheKey: string,
  buffer: ArrayBuffer,
): Promise<LoadedGlbTemplate> {
  const loader = getSharedGltfLoader();
  const promise = new Promise<LoadedGlbTemplate>((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(parseTemplateFromGltf(cacheKey, gltf)),
      (err) => reject(err),
    );
  });
  templateCache.set(cacheKey, promise);
  return promise;
}

/**
 * Calibrates Mixamo / Blender FBX-to-GLB PBR materials so steel armor looks rich and metallic,
 * human skin stays natural matte (never metallic or blown-out white), and eyes keep crisp catchlights.
 */
function calibratePbrMaterials(
  model: THREE.Object3D,
  options: InstantiateGlbOptions,
): THREE.MeshStandardMaterial[] {
  const calibrated: THREE.MeshStandardMaterial[] = [];

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const meshName = (mesh.name || '').toLowerCase();
    const isSkinOnlyMesh = /head_hands|body_mesh|skin|face/i.test(meshName);
    const isArmorMesh = /armor|helmet|shield|sword|weapons|paladin|nightshade|shoulder|body$/i.test(meshName);
    const isEyeMesh = /eye/i.test(meshName);
    const isEyelashOrHair = /eyelash|hair|cloak|cloth|skirt/i.test(meshName);

    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      const matName = (mat.name || '').toLowerCase();

      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = Math.min(mat.map.anisotropy || 1, globalAnisotropyCap);
        mat.map.needsUpdate = true;
      }
      if (mat.normalMap) {
        mat.normalMap.anisotropy = Math.min(mat.normalMap.anisotropy || 1, globalAnisotropyCap);
      }
      if (mat.emissiveMap) {
        mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      }

      if (isEyeMesh || /eye/i.test(matName)) {
        mat.metalness = 0.04;
        mat.roughness = 0.14;
        mat.envMapIntensity = 1.15;
      } else if (isSkinOnlyMesh || /body_mat|skin/i.test(matName)) {
        // Warm natural human skin — never plastic or metallic
        mat.metalness = 0.04;
        mat.roughness = 0.68;
        mat.envMapIntensity = 0.65;
      } else if (isEyelashOrHair || /transparent/i.test(matName)) {
        mat.metalness = 0.05;
        mat.roughness = 0.72;
        mat.envMapIntensity = 0.6;
        if (/eyelash|transparent/i.test(meshName) || /transparent/i.test(matName)) {
          mat.alphaTest = 0.35;
          mat.side = THREE.DoubleSide;
        }
      } else if (
        options.role === 'hero' &&
        (options.classOrMonsterId === 'knight' ||
          options.classOrMonsterId === 'paladin' ||
          options.classOrMonsterId === 'necromancer_knight') &&
        isArmorMesh
      ) {
        // Brushed medieval steel plate: balanced reflections, never blown-out white
        mat.metalness = options.classOrMonsterId === 'paladin' ? 0.62 : 0.56;
        mat.roughness = 0.38;
        mat.envMapIntensity = 0.92;
      } else if (options.role === 'monster') {
        // Organic hide / stone / bone — fix MAW_MAT roughness=0 mirror artifact
        mat.metalness = /armor|ring|shoulder/i.test(meshName) ? 0.38 : 0.1;
        mat.roughness = Math.max(0.54, mat.roughness || 0.66);
        mat.envMapIntensity = 0.72;
      } else {
        // Cloth, leather, robes, archer gear
        mat.metalness = Math.min(0.22, mat.metalness ?? 0.15);
        mat.roughness = Math.max(0.52, mat.roughness ?? 0.62);
        mat.envMapIntensity = 0.72;
      }

      if (mat.normalMap) {
        mat.normalScale = new THREE.Vector2(1.05, 1.05);
      }

      mat.needsUpdate = true;
      calibrated.push(mat);
      return mat;
    });

    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  return calibrated;
}

/**
 * Builds Three.js AnimationClips retargeted dynamically to the exact bone names of a loaded GLB skeleton.
 */
function buildRetargetedMixamoClips(
  model: THREE.Object3D,
  library: MixamoClipLibraryJson,
): Partial<Record<HeroAnimationPreview, THREE.AnimationClip>> {
  const boneMap = new Map<string, THREE.Object3D>();
  model.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const canonical = stripMixamoBonePrefix(obj.name);
      if (canonical && canonical.toLowerCase() !== 'armature' && !boneMap.has(canonical)) {
        boneMap.set(canonical, obj);
      }
    }
  });

  if (boneMap.size < 8) return {};

  const result: Partial<Record<HeroAnimationPreview, THREE.AnimationClip>> = {};
  const actionKeys: HeroAnimationPreview[] = [
    'idle',
    'walk',
    'run',
    'attack',
    'defend',
    'skill',
    'hit',
    'die',
    'celebrate',
    'jump',
  ];

  for (const key of actionKeys) {
    const clipDef = library[key];
    if (!clipDef) continue;

    const tracks: THREE.KeyframeTrack[] = [];
    for (const t of clipDef.tracks) {
      if (t.bone.toLowerCase() === 'armature') continue;
      const targetBone = boneMap.get(t.bone);
      if (!targetBone) continue;

      if (t.prop === 'quaternion') {
        if (t.bone === 'Hips') {
          // CRITICAL: Mixamo GLBs store +90° X on Armature and -90° X on Hips rest pose.
          // Left-multiplying by the bone's rest quaternion preserves upright Y-up orientation!
          const restQ = targetBone.quaternion.clone();
          const animQ = new THREE.Quaternion();
          const finalQ = new THREE.Quaternion();
          const fixedVals: number[] = [];
          for (let i = 0; i < t.values.length; i += 4) {
            animQ.set(t.values[i], t.values[i + 1], t.values[i + 2], t.values[i + 3]);
            finalQ.copy(restQ).multiply(animQ);
            fixedVals.push(finalQ.x, finalQ.y, finalQ.z, finalQ.w);
          }
          tracks.push(
            new THREE.QuaternionKeyframeTrack(`${targetBone.name}.quaternion`, t.times, fixedVals),
          );
        } else {
          tracks.push(
            new THREE.QuaternionKeyframeTrack(`${targetBone.name}.quaternion`, t.times, t.values),
          );
        }
      }
      // Note: Intentionally omit raw Hips.position tracks so Z-up/cm Mixamo armatures stay locked flush at y = 0.
    }

    if (tracks.length > 0) {
      result[key] = new THREE.AnimationClip(key, clipDef.duration, tracks);
    }
  }

  return result;
}

/**
 * Normalizes any loaded GLB model using exact BoundingBox & BoundingSphere:
 * - Scales uniformly to targetHeight (default 1.85m for human heroes)
 * - Centers X and Z cleanly at (0, 0)
 * - Grounds feet flush at y = 0
 * - Locates key anatomical sockets (RightHand, LeftHand, Spine2, Head)
 */
export async function instantiateGlbCharacter(
  template: LoadedGlbTemplate,
  options: InstantiateGlbOptions,
): Promise<GlbRigInstance> {
  const root = new THREE.Group();
  root.name = `GlbCharacter_${options.classOrMonsterId}`;

  const model = SkeletonUtils.clone(template.scene);
  root.add(model);

  const calibratedMaterials = calibratePbrMaterials(model, options);

  // Discover anatomical bones & optional helmet mesh first
  let rightHandBone: THREE.Object3D | null = null;
  let leftHandBone: THREE.Object3D | null = null;
  let rightArmBone: THREE.Object3D | null = null;
  let rightForeArmBone: THREE.Object3D | null = null;
  let leftArmBone: THREE.Object3D | null = null;
  let leftForeArmBone: THREE.Object3D | null = null;
  let spineBone: THREE.Object3D | null = null;
  let spineBackBone: THREE.Object3D | null = null;
  let headBone: THREE.Object3D | null = null;
  let headTopBone: THREE.Object3D | null = null;
  const footBones: THREE.Object3D[] = [];
  const allBones: THREE.Object3D[] = [];
  const helmetMeshes: THREE.Object3D[] = [];

  model.traverse((obj) => {
    const canon = stripMixamoBonePrefix(obj.name).toLowerCase();
    if ((obj as THREE.Bone).isBone) {
      allBones.push(obj);
    }
    if (!rightHandBone && (canon === 'righthand' || canon === 'hand_r' || canon === 'hand.r' || canon === 'r_hand')) {
      rightHandBone = obj;
    }
    if (!leftHandBone && (canon === 'lefthand' || canon === 'hand_l' || canon === 'hand.l' || canon === 'l_hand')) {
      leftHandBone = obj;
    }
    if (!rightArmBone && (canon === 'rightarm' || canon === 'upperarm_r' || canon === 'arm_r')) {
      rightArmBone = obj;
    }
    if (!rightForeArmBone && (canon === 'rightforearm' || canon === 'forearm_r' || canon === 'lowerarm_r')) {
      rightForeArmBone = obj;
    }
    if (!leftArmBone && (canon === 'leftarm' || canon === 'upperarm_l' || canon === 'arm_l')) {
      leftArmBone = obj;
    }
    if (!leftForeArmBone && (canon === 'leftforearm' || canon === 'forearm_l' || canon === 'lowerarm_l')) {
      leftForeArmBone = obj;
    }
    if (!spineBone && canon === 'spine') spineBone = obj;
    if (!spineBackBone && (canon === 'spine2' || canon === 'spine1' || canon === 'chest')) spineBackBone = obj;
    if (!headBone && canon === 'head') headBone = obj;
    if (!headTopBone && canon === 'headtop_end') headTopBone = obj;
    if (canon === 'lefttoebase' || canon === 'righttoebase' || canon === 'leftfoot' || canon === 'rightfoot') {
      footBones.push(obj);
    }
    if (/helmet|helm|hat/i.test(obj.name) && (obj as THREE.Mesh).isMesh) {
      helmetMeshes.push(obj);
    }
  });

  // Bind AnimationMixer BEFORE measuring bounds so we measure the true upright posed character!
  const mixer = new THREE.AnimationMixer(model);
  const actions: Partial<Record<HeroAnimationPreview, THREE.AnimationAction>> = {};
  let boundClipCount = 0;

  if (template.animations.length > 0) {
    const matched = matchGlbClipNamesToActions(template.animations.map((c) => c.name));
    (Object.entries(matched) as [HeroAnimationPreview, string][]).forEach(([actionKey, clipName]) => {
      const clip = template.animations.find((c) => c.name === clipName);
      if (clip) {
        const act = mixer.clipAction(clip);
        if (actionKey === 'die') {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        }
        actions[actionKey] = act;
        boundClipCount += 1;
      }
    });
  }

  // Fill any missing actions from the shared motion-captured Mixamo clip library
  const mixamoLib = await loadMixamoClipLibrary();
  if (mixamoLib) {
    const retargeted = buildRetargetedMixamoClips(model, mixamoLib);
    (Object.entries(retargeted) as [HeroAnimationPreview, THREE.AnimationClip][]).forEach(
      ([actionKey, clip]) => {
        if (!actions[actionKey]) {
          const act = mixer.clipAction(clip);
          if (actionKey === 'die') {
            act.setLoop(THREE.LoopOnce, 1);
            act.clampWhenFinished = true;
          }
          actions[actionKey] = act;
          boundClipCount += 1;
        }
      },
    );
  }

  let activeActionKey: HeroAnimationPreview = 'idle';
  if (actions.idle) {
    actions.idle.play();
    // Apply Idle pose immediately so measurements & very first rendered frame are upright heroic Idle!
    mixer.update(0.05);
  }

  // Measure posed skeleton bounds accurately (SkinnedMesh Box3 ignores bone deformations unless measured via bones)
  root.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  if (allBones.length >= 10) {
    for (const b of allBones) {
      b.getWorldPosition(wp);
      if (wp.y < minY) minY = wp.y;
      if (wp.y > maxY) maxY = wp.y;
      if (wp.x < minX) minX = wp.x;
      if (wp.x > maxX) maxX = wp.x;
      if (wp.z < minZ) minZ = wp.z;
      if (wp.z > maxZ) maxZ = wp.z;
    }
    if (footBones.length > 0) {
      let lowestFoot = Infinity;
      for (const fb of footBones) {
        fb.getWorldPosition(wp);
        if (wp.y < lowestFoot) lowestFoot = wp.y;
      }
      // Account for boot sole thickness below toe/ankle joint (~3.5% of total bone span)
      const boneSpan = Math.max(0.1, maxY - lowestFoot);
      minY = lowestFoot - boneSpan * 0.035;
    }
    if (!headTopBone && headBone) {
      (headBone as THREE.Object3D).getWorldPosition(wp);
      const boneSpan = Math.max(0.1, wp.y - minY);
      maxY = Math.max(maxY, wp.y + boneSpan * 0.14);
    }
  } else {
    const rawBox = new THREE.Box3().setFromObject(model);
    minY = rawBox.min.y;
    maxY = rawBox.max.y;
    minX = rawBox.min.x;
    maxX = rawBox.max.x;
    minZ = rawBox.min.z;
    maxZ = rawBox.max.z;
  }

  const targetHeight = options.targetHeight ?? 1.88;
  const rawHeight = Math.max(0.05, maxY - minY);
  const uniformScale = targetHeight / rawHeight;
  const rawCenterX = (minX + maxX) * 0.5;
  const rawCenterZ = (minZ + maxZ) * 0.5;

  model.scale.setScalar(uniformScale);
  model.position.set(
    -rawCenterX * uniformScale,
    -minY * uniformScale,
    -rawCenterZ * uniformScale,
  );
  root.updateMatrixWorld(true);

  const finalWidth = Math.max(0.55, (maxX - minX) * uniformScale + 0.25);
  const finalDepth = Math.max(0.45, (maxZ - minZ) * uniformScale + 0.2);
  const finalRadius = Math.hypot(finalWidth * 0.5, targetHeight * 0.5, finalDepth * 0.5);

  let headY = targetHeight * 0.87;
  if (headBone) {
    (headBone as THREE.Object3D).getWorldPosition(wp);
    root.worldToLocal(wp);
    if (wp.y > targetHeight * 0.65 && wp.y < targetHeight * 0.99) {
      headY = wp.y + targetHeight * 0.045;
    }
  }

  const bounds: ModelBoundsMetrics = {
    height: targetHeight,
    width: finalWidth,
    depth: finalDepth,
    radius: finalRadius,
    centerY: targetHeight * 0.5,
    headY,
  };

  const registryId = ++animRegistrySerial;
  activeAnimationRegistry.set(registryId, 1);

  let oneShotActiveKey: HeroAnimationPreview | null = null;
  let oneShotRemaining = 0;
  let oneShotSustained = false;
  let locomotionBlendMode = false;

  const ensureLocomotionLoopRunning = (act: THREE.AnimationAction | undefined) => {
    if (!act) return;
    if (!act.isRunning()) {
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.clampWhenFinished = false;
      act.enabled = true;
      act.play();
    }
  };

  const setLocomotionBlend = (blend: GlbLocomotionBlend, dt = 0.016) => {
    locomotionBlendMode = true;
    const locoKeys: ('idle' | 'walk' | 'run')[] = ['idle', 'walk', 'run'];
    const targets: Record<'idle' | 'walk' | 'run', number> = {
      idle: blend.idle,
      walk: blend.walk,
      run: blend.run,
    };

    // During an active one-shot action, attenuate locomotion smoothly rather than hard-snapping
    const oneShotFactor = oneShotActiveKey ? (oneShotRemaining > 0.08 ? 0.12 : 0.45) : 1.0;
    const alpha = 1 - Math.exp(-15 * Math.max(0.001, Math.min(0.1, dt)));

    let runningCount = oneShotActiveKey ? 1 : 0;
    for (const key of locoKeys) {
      const act = actions[key];
      if (!act) continue;
      ensureLocomotionLoopRunning(act);
      const targetW = Math.max(0, Math.min(1, targets[key] * oneShotFactor));
      const curW = act.getEffectiveWeight();
      const nextW = curW + (targetW - curW) * alpha;
      act.setEffectiveWeight(nextW < 0.004 && targetW === 0 ? 0 : nextW);
      if (key === 'walk' || key === 'run') {
        act.setEffectiveTimeScale(blend.timeScale);
      } else {
        act.setEffectiveTimeScale(1.0);
      }
      if (nextW > 0.02) runningCount += 1;
    }

    if (targets.run > 0.5) activeActionKey = 'run';
    else if (targets.walk > 0.25) activeActionKey = 'walk';
    else activeActionKey = 'idle';

    activeAnimationRegistry.set(registryId, Math.max(1, runningCount));
  };

  const triggerOneShot = (
    nextKey: HeroAnimationPreview,
    durationHintSec?: number,
    fadeSeconds = 0.08,
    loopSustained = false,
  ) => {
    const resolvedKey = actions[nextKey] ? nextKey : actions.attack ? 'attack' : 'idle';
    const nextAction = actions[resolvedKey];
    if (!nextAction) return;

    // Fade out any previous one-shot action
    if (oneShotActiveKey && oneShotActiveKey !== resolvedKey) {
      const prevOneShot = actions[oneShotActiveKey];
      if (prevOneShot && prevOneShot !== nextAction) {
        prevOneShot.fadeOut(fadeSeconds);
      }
    }

    nextAction.reset();
    nextAction.enabled = true;
    const clipDur = nextAction.getClip().duration || 0.7;
    if (resolvedKey === 'die' || !loopSustained) {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
      const desiredDur = durationHintSec && durationHintSec > 0.12 ? durationHintSec : clipDur;
      nextAction.setEffectiveTimeScale(Math.max(0.65, Math.min(2.6, clipDur / desiredDur)));
      oneShotRemaining = desiredDur;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
      nextAction.setEffectiveTimeScale(1.0);
      oneShotRemaining = durationHintSec ?? 0.5;
    }
    nextAction.setEffectiveWeight(1.0);
    nextAction.fadeIn(fadeSeconds);
    nextAction.play();

    oneShotActiveKey = resolvedKey;
    oneShotSustained = loopSustained;
    activeActionKey = resolvedKey;
    activeAnimationRegistry.set(registryId, 2);
  };

  const clearOneShot = (fadeSeconds = 0.12) => {
    if (!oneShotActiveKey) return;
    const act = actions[oneShotActiveKey];
    if (act) {
      act.fadeOut(fadeSeconds);
    }
    oneShotActiveKey = null;
    oneShotRemaining = 0;
    oneShotSustained = false;
  };

  const playAction = (nextKey: HeroAnimationPreview, fadeSeconds = 0.2) => {
    locomotionBlendMode = false;
    oneShotActiveKey = null;
    oneShotRemaining = 0;
    const resolvedKey = actions[nextKey] ? nextKey : actions.idle ? 'idle' : nextKey;
    const nextAction = actions[resolvedKey];
    if (!nextAction) return;
    if (resolvedKey === activeActionKey && nextAction.isRunning()) return;

    const prevAction = actions[activeActionKey];
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1.0);
    nextAction.setEffectiveTimeScale(1.0);
    if (resolvedKey === 'die') {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.clampWhenFinished = false;
    }
    nextAction.play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSeconds, false);
    }
    activeActionKey = resolvedKey;
    activeAnimationRegistry.set(registryId, 1);
  };

  // Scratch Euler & Quaternion for zero-GC additive upper-body bone pose modulation
  const _deltaQ = new THREE.Quaternion();
  const _deltaE = new THREE.Euler(0, 0, 0, 'XYZ');

  const applyBoneAdditive = (bone: THREE.Object3D | null, rx: number, ry: number, rz: number) => {
    if (!bone || (Math.abs(rx) < 0.001 && Math.abs(ry) < 0.001 && Math.abs(rz) < 0.001)) return;
    _deltaE.set(rx, ry, rz, 'XYZ');
    _deltaQ.setFromEuler(_deltaE);
    bone.quaternion.multiply(_deltaQ);
  };

  const applyCombatOverlay = (params: GlbCombatOverlayParams) => {
    const leanX = params.leanX ?? 0;
    const bankZ = params.bankZ ?? 0;
    const hurt = params.hurtIntensity ?? 0;
    const brakeTilt = params.isBraking ? -0.14 : 0;
    const staggerTilt = params.isStaggered ? -0.22 : 0;
    const recoverPose = params.isRecovering ? 0.08 : 0;

    // Subtle body lean/bank, braking counterbalance, & hit stagger on spine/head (zero clipping)
    applyBoneAdditive(
      spineBone,
      leanX * 0.65 - hurt * 0.34 + brakeTilt + staggerTilt + recoverPose,
      0,
      bankZ * 0.55 + hurt * 0.14,
    );
    applyBoneAdditive(headBone, -leanX * 0.3 - hurt * 0.28 - staggerTilt * 0.45, hurt * 0.18, 0);

    // Weapon shoulder/forearm clearance offset so greatswords/hammers/staves/shields stay outside chest & hips
    if (options.role === 'hero') {
      const mountArmOut = params.isMounted ? 0.14 : 0;
      const brakeArmFlare = params.isBraking ? 0.12 : 0;
      applyBoneAdditive(rightArmBone, params.isMounted ? -0.26 : 0, 0, -0.15 - mountArmOut - brakeArmFlare);
      applyBoneAdditive(rightForeArmBone, -0.12, 0, 0);
      applyBoneAdditive(leftArmBone, params.isMounted ? -0.22 : 0, 0, 0.13 + mountArmOut + brakeArmFlare);
    }

    if (params.isStaggered) {
      applyBoneAdditive(spineBackBone, -0.18, 0.14, 0.12);
      applyBoneAdditive(rightArmBone, 0.22, 0, -0.35);
      applyBoneAdditive(leftArmBone, 0.18, 0, 0.35);
      return;
    }

    if (params.isBlocking) {
      applyBoneAdditive(spineBackBone, 0.14, 0.34, 0);
      applyBoneAdditive(leftArmBone, -0.78, 0.42, 0.28);
      applyBoneAdditive(leftForeArmBone, -0.82, 0, 0);
      applyBoneAdditive(rightArmBone, -0.25, -0.22, -0.3);
      return;
    }

    if (!params.style) return;
    const p = Math.max(0, Math.min(1, params.progress));
    // Bell-shaped envelope peaking at active hit frame (~p = 0.45)
    const swingEnv = Math.sin(p * Math.PI);
    const windupEnv = p < 0.38 ? Math.sin((p / 0.38) * Math.PI * 0.5) : Math.max(0, 1 - (p - 0.38) / 0.62);
    const strikeEnv = p >= 0.32 && p <= 0.72 ? Math.sin(((p - 0.32) / 0.4) * Math.PI) : 0;

    switch (params.style) {
      case 'fast_slash':
        applyBoneAdditive(spineBackBone, strikeEnv * 0.22 - windupEnv * 0.14, -windupEnv * 0.42 + strikeEnv * 0.58, 0);
        applyBoneAdditive(rightArmBone, -windupEnv * 0.95 + strikeEnv * 0.65, strikeEnv * 0.55, -0.26 * swingEnv);
        applyBoneAdditive(rightForeArmBone, -0.35 * windupEnv, 0, 0);
        break;
      case 'heavy_slam':
        applyBoneAdditive(spineBackBone, -windupEnv * 0.26 + strikeEnv * 0.44, 0, 0);
        applyBoneAdditive(rightArmBone, -windupEnv * 1.35 + strikeEnv * 1.15, 0.15, -0.22);
        applyBoneAdditive(leftArmBone, -windupEnv * 0.95 + strikeEnv * 0.68, -0.2, 0.18);
        break;
      case 'charged_strike':
        applyBoneAdditive(spineBackBone, strikeEnv * 0.32, -windupEnv * 0.38 + strikeEnv * 0.48, 0);
        applyBoneAdditive(rightArmBone, -0.55 * windupEnv + 0.35 * strikeEnv, -0.45 * windupEnv + 0.6 * strikeEnv, -0.25);
        applyBoneAdditive(rightForeArmBone, -0.75 * windupEnv + 0.45 * strikeEnv, 0, 0);
        break;
      case 'aoe_spin':
        applyBoneAdditive(spineBackBone, 0.18 * swingEnv, p * Math.PI * 0.9, 0);
        applyBoneAdditive(rightArmBone, -0.45 * swingEnv, 0.65 * swingEnv, -0.82 * swingEnv);
        applyBoneAdditive(leftArmBone, -0.32 * swingEnv, -0.45 * swingEnv, 0.62 * swingEnv);
        break;
      case 'dual_slash': {
        const sub = Math.sin(p * Math.PI * 2);
        applyBoneAdditive(spineBackBone, 0.24 * swingEnv, sub * 0.45, 0);
        applyBoneAdditive(rightArmBone, -0.6 * swingEnv + sub * 0.55, 0.4 * swingEnv, -0.32);
        applyBoneAdditive(leftArmBone, -0.6 * swingEnv - sub * 0.55, -0.4 * swingEnv, 0.32);
        break;
      }
      case 'bow_shot':
        // Left arm aims bow straight ahead; right arm draws bowstring back to cheek & releases!
        applyBoneAdditive(spineBackBone, 0.05, -0.52 * swingEnv, 0);
        applyBoneAdditive(leftArmBone, -0.92 * swingEnv, 0.32 * swingEnv, 0.42 * swingEnv);
        applyBoneAdditive(rightArmBone, -0.88 * windupEnv - 0.18 * strikeEnv, -0.45 * windupEnv + 0.25 * strikeEnv, -0.35 * swingEnv);
        applyBoneAdditive(rightForeArmBone, -1.15 * windupEnv + 0.35 * strikeEnv, 0, 0);
        break;
      case 'ranged_cast':
      case 'staff_channel':
        applyBoneAdditive(spineBackBone, -0.14 * windupEnv + 0.22 * strikeEnv, 0.18 * strikeEnv, 0);
        applyBoneAdditive(rightArmBone, -1.05 * swingEnv, 0.22 * strikeEnv, -0.28 * swingEnv);
        applyBoneAdditive(leftArmBone, -0.58 * swingEnv, -0.25 * strikeEnv, 0.22 * swingEnv);
        break;
      case 'heal_prayer':
        applyBoneAdditive(spineBackBone, -0.18 * swingEnv, 0, 0);
        applyBoneAdditive(rightArmBone, -1.25 * swingEnv, 0, -0.32 * swingEnv);
        applyBoneAdditive(leftArmBone, -1.15 * swingEnv, 0, 0.32 * swingEnv);
        applyBoneAdditive(headBone, -0.15 * swingEnv, 0, 0);
        break;
      case 'summon_ritual':
        applyBoneAdditive(spineBackBone, -0.2 * windupEnv + 0.28 * strikeEnv, Math.sin(p * Math.PI * 2) * 0.25, 0);
        applyBoneAdditive(rightArmBone, -1.3 * swingEnv, 0.3, -0.4 * swingEnv);
        applyBoneAdditive(leftArmBone, -1.1 * swingEnv, -0.3, 0.4 * swingEnv);
        break;
      case 'shield_bash':
        applyBoneAdditive(spineBackBone, 0.22 * strikeEnv, -0.35 * windupEnv + 0.55 * strikeEnv, 0);
        applyBoneAdditive(leftArmBone, -0.95 * swingEnv, 0.65 * strikeEnv, 0.22);
        break;
      case 'dodge_roll':
        applyBoneAdditive(spineBone, 0.62 * swingEnv, 0, 0);
        applyBoneAdditive(rightArmBone, 0.45 * swingEnv, 0, -0.35);
        applyBoneAdditive(leftArmBone, 0.45 * swingEnv, 0, 0.35);
        break;
      case 'counter_strike':
        applyBoneAdditive(spineBackBone, 0.2 * strikeEnv, 0.62 * strikeEnv, 0);
        applyBoneAdditive(leftArmBone, -0.75 * windupEnv, 0.4, 0.25);
        applyBoneAdditive(rightArmBone, -0.85 * strikeEnv, 0.45 * strikeEnv, -0.25);
        break;
      default:
        break;
    }
  };

  const setHelmetVisible = (visible: boolean) => {
    for (const h of helmetMeshes) {
      h.visible = visible;
    }
  };

  const setEmissiveFlash = (hex: number, intensity: number) => {
    for (const mat of calibratedMaterials) {
      mat.emissive.setHex(hex);
      mat.emissiveIntensity = intensity;
    }
  };

  const update = (dt: number) => {
    if (oneShotActiveKey && oneShotRemaining > 0 && !oneShotSustained) {
      oneShotRemaining -= dt;
      if (oneShotRemaining <= 0) {
        oneShotRemaining = 0;
        const finishedAct = actions[oneShotActiveKey];
        if (finishedAct && oneShotActiveKey !== 'die') {
          finishedAct.fadeOut(0.14);
        }
        if (oneShotActiveKey !== 'die') {
          oneShotActiveKey = null;
        }
      }
    }
    mixer.update(dt);
  };

  const dispose = () => {
    activeAnimationRegistry.delete(registryId);
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    for (const mat of calibratedMaterials) {
      mat.dispose();
    }
  };

  return {
    root,
    model,
    mixer,
    actions,
    bounds,
    stats: {
      url: template.url,
      sourceLabel: options.sourceLabel,
      isCustomUpload: Boolean(options.isCustomUpload),
      triangleCount: template.triangleCount,
      boneCount: template.boneCount,
      clipCount: boundClipCount,
      heightMeters: Number(targetHeight.toFixed(2)),
      meshNames: template.meshNames,
    },
    rightHandBone,
    leftHandBone,
    spineBackBone,
    headBone,
    playAction,
    setLocomotionBlend,
    triggerOneShot,
    clearOneShot,
    applyCombatOverlay,
    getActiveAction: () => (locomotionBlendMode && oneShotActiveKey ? oneShotActiveKey : activeActionKey),
    setHelmetVisible,
    setEmissiveFlash,
    update,
    dispose,
  };
}

// === OPTIONAL LOCAL CUSTOM .GLB OVERRIDE STORE (IndexedDB + In-Memory Fallback) ===

const IDB_NAME = 'valdris_custom_glb_overrides_v1';
const IDB_STORE = 'models';
const memoryCustomGlbs = new Map<string, { fileName: string; buffer: ArrayBuffer }>();

function openOverrideDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCustomClassGlb(
  classId: string,
  fileName: string,
  buffer: ArrayBuffer,
): Promise<void> {
  memoryCustomGlbs.set(classId, { fileName, buffer });
  // Invalidate any previous cached parsed template for this class override
  templateCache.delete(`custom://${classId}`);
  const db = await openOverrideDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ fileName, buffer }, classId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCustomClassGlb(
  classId: string,
): Promise<{ fileName: string; buffer: ArrayBuffer } | null> {
  if (memoryCustomGlbs.has(classId)) {
    return memoryCustomGlbs.get(classId)!;
  }
  const db = await openOverrideDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(classId);
      req.onsuccess = () => {
        const val = req.result as { fileName: string; buffer: ArrayBuffer } | undefined;
        if (val?.buffer) {
          memoryCustomGlbs.set(classId, val);
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearCustomClassGlb(classId: string): Promise<void> {
  memoryCustomGlbs.delete(classId);
  templateCache.delete(`custom://${classId}`);
  const db = await openOverrideDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(classId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
