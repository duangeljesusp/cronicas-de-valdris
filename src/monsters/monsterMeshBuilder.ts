import * as THREE from 'three';
import {
  getDragonScaleMaps,
  getEyeballTexture,
  getGolemStoneMaps,
  getHammeredMetalMaps,
  getLeatherBumpMap,
  getWeatheredBoneTexture,
  getWolfFurTexture,
} from '../characters/characterMaterials';
import {
  GlbRigInstance,
  instantiateGlbCharacter,
  loadGlbTemplate,
} from '../characters/glbAssetManager';
import { MONSTER_GLB_MANIFEST } from '../characters/modelAssetRegistry';
import {
  DIFFICULTY_TIER_MODIFIERS,
  EnemyAiState,
  EnemyDifficultyTier,
} from '../ai/enemyBrain';
import { EnemyReactionType } from '../combat/combatEvents';
import { computeLocomotionBlendWeights } from '../combat/combatStateMachine';
import { MonsterTypeId } from './monsterDefinitions';

export interface MonsterMeshRig {
  root: THREE.Group;
  body: THREE.Group;
  hitProxy: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  setLodTier: (tier: 'high' | 'medium' | 'low' | 'culled') => void;
  setHitFlash: (active: boolean) => void;
  ensureGlbLoaded: () => void;
  isGlbLoaded: () => boolean;
  setShadowEnabled: (enabled: boolean) => void;
  dispose?: () => void;
  updateAnimation: (params: {
    dt: number;
    elapsed: number;
    aiState: EnemyAiState;
    dyingProgress: number;
    telegraphProgress: number;
    hpRatio: number;
    isEnraged?: boolean;
    isGuarding?: boolean;
    inFrustum?: boolean;
    animStride?: 0 | 1 | 2 | 4;
    moveSpeedRatio?: number;
    hitReactionTimer?: number;
    hitReactionType?: EnemyReactionType;
    bossPhase?: 1 | 2 | 3;
  }) => void;
}

function makeLathe(pts: [number, number][], segs = 14, sx = 1, sz = 1): THREE.BufferGeometry {
  const ordered = [...pts].sort((a, b) => a[1] - b[1]);
  const geo = new THREE.LatheGeometry(
    ordered.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y)),
    segs,
  );
  if (sx !== 1 || sz !== 1) geo.scale(sx, 1, sz);
  geo.computeVertexNormals();
  return geo;
}

function makeMembraneWing(side: -1 | 1, scale: number, boneMat: THREE.Material, webMat: THREE.Material): THREE.Group {
  const wg = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.6 * scale, 0.75 * scale, 1.35 * scale, 0.92 * scale);
  s.quadraticCurveTo(1.75 * scale, 0.55 * scale, 1.88 * scale, 0.12 * scale);
  s.quadraticCurveTo(1.38 * scale, 0.16 * scale, 1.2 * scale, -0.32 * scale);
  s.quadraticCurveTo(0.84 * scale, -0.05 * scale, 0.65 * scale, -0.52 * scale);
  s.quadraticCurveTo(0.32 * scale, -0.22 * scale, 0.05 * scale, -0.45 * scale);
  s.closePath();

  const webGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.02,
    bevelEnabled: false,
  });
  if (side === -1) webGeo.scale(-1, 1, 1);
  const web = new THREE.Mesh(webGeo, webMat);
  wg.add(web);

  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.04, 0),
    new THREE.Vector3(side * 0.62 * scale, 0.72 * scale, 0),
    new THREE.Vector3(side * 1.35 * scale, 0.92 * scale, 0),
    new THREE.Vector3(side * 1.85 * scale, 0.16 * scale, 0),
  ]);
  wg.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.045 * scale, 6, false), boneMat));

  for (const [fx, fy] of [
    [1.2, -0.3],
    [0.65, -0.5],
  ]) {
    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.3 * scale, 0.88 * scale, 0),
      new THREE.Vector3(side * fx * scale, fy * scale, 0),
    ]);
    wg.add(new THREE.Mesh(new THREE.TubeGeometry(fCurve, 6, 0.025 * scale, 5, false), boneMat));
  }
  return wg;
}

export function buildMonsterRig(
  monsterId: string,
  type: MonsterTypeId,
  contactShadowTex: THREE.Texture,
  tier: EnemyDifficultyTier = 'normal',
): MonsterMeshRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const glbMountGroup = new THREE.Group();
  glbMountGroup.name = `MonsterGlbMount_${type}`;
  root.add(glbMountGroup);

  const detailGroup = new THREE.Group();
  body.add(detailGroup);

  const isBoss = type === 'abyssal_lord' || type === 'dragon' || type === 'catacomb_lord';
  const tierMod = DIFFICULTY_TIER_MODIFIERS[tier];
  const glbManifestEntry = MONSTER_GLB_MANIFEST[type];
  let activeGlbRig: GlbRigInstance | null = null;
  let glbLoadRequested = false;
  let shadowsAllowed = true;
  let disposed = false;
  let animFrameTick = Math.abs(
    monsterId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0),
  ) % 4;
  let animDtAccum = 0;

  const applyShadowFlag = (enabled: boolean) => {
    shadowsAllowed = enabled;
    const targetObj = activeGlbRig ? activeGlbRig.root : body;
    targetObj.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).castShadow = enabled;
      }
    });
  };

  // Lazy on-demand .GLB loading: only fetch & instantiate when monster approaches player load radius
  const ensureGlbLoaded = () => {
    if (!glbManifestEntry || glbLoadRequested || disposed) return;
    glbLoadRequested = true;
    void loadGlbTemplate(glbManifestEntry.glbPath)
      .then((template) =>
        instantiateGlbCharacter(template, {
          targetHeight: glbManifestEntry.targetHeight,
          role: 'monster',
          classOrMonsterId: type,
          sourceLabel: glbManifestEntry.sourceAssetName,
          castShadow: shadowsAllowed,
        }),
      )
      .then((inst) => {
        if (disposed) {
          inst.dispose();
          return;
        }
        activeGlbRig = inst;
        glbMountGroup.add(inst.root);
        body.visible = false;
        applyShadowFlag(shadowsAllowed);
      })
      .catch(() => {
        // Keep articulated fallback visible if GLB fails
      });
  };

  const metalMaps = getHammeredMetalMaps();
  const leatherBump = getLeatherBumpMap();

  const shadowRadius =
    type === 'dragon'
      ? 2.2
      : type === 'abyssal_lord' || type === 'catacomb_lord'
        ? 1.8
        : type === 'golem' || type === 'demon'
          ? 1.5
          : type === 'wolf' || type === 'spider'
            ? 1.25
            : 1.0;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 20),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: isBoss ? 0.65 : 0.5,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Subtle rank ring for Elite, Champion, Boss, and World Boss enemies
  let tierRing: THREE.Mesh | null = null;
  if (tierMod.ringColor !== 0x000000) {
    tierRing = new THREE.Mesh(
      new THREE.RingGeometry(shadowRadius * 0.92, shadowRadius * 1.12, 24),
      new THREE.MeshBasicMaterial({
        color: tierMod.ringColor,
        transparent: true,
        opacity: isBoss ? 0.55 : 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    tierRing.rotation.x = -Math.PI / 2;
    tierRing.position.y = 0.032;
    root.add(tierRing);
  }

  // Translucent tactical Shield Barrier shown when Skeleton/Golem enters 'guard' stance
  const guardBarrierMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const guardBarrier = new THREE.Mesh(new THREE.CircleGeometry(0.95, 18), guardBarrierMat);
  guardBarrier.position.set(0, 1.25, 0.85);
  guardBarrier.visible = false;
  root.add(guardBarrier);

  // Tactical Status Ring (gold/violet pulse during Boss 'vulnerable' window; crimson when Enraged)
  const statusRingMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const statusRing = new THREE.Mesh(
    new THREE.RingGeometry(shadowRadius * 1.16, shadowRadius * 1.38, 24),
    statusRingMat,
  );
  statusRing.rotation.x = -Math.PI / 2;
  statusRing.position.y = 0.05;
  statusRing.visible = false;
  root.add(statusRing);

  const telegraphMat = new THREE.MeshBasicMaterial({
    color: isBoss ? 0xdc2626 : 0xef4444,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(isBoss ? 1.6 : 0.95, isBoss ? 3.2 : 1.5, 28),
    telegraphMat,
  );
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.045;
  root.add(telegraphRing);

  const flashableMaterials: THREE.MeshStandardMaterial[] = [];
  const limbs: THREE.Object3D[] = [];
  const wingHalves: THREE.Group[] = [];
  const orbitingRocks: THREE.Mesh[] = [];
  let tailGroup: THREE.Group | null = null;
  let jawPivot: THREE.Group | null = null;

  if (type === 'goblin') {
    // === GOBLIN: Oversized sculpted head, long pointed ears, hooked nose, fanged mouth, articulated fingers, scrap armor & curved dagger ===
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x56823c,
      roughness: 0.74,
      metalness: 0.04,
      bumpMap: leatherBump,
      bumpScale: 0.015,
    });
    const ragMat = new THREE.MeshStandardMaterial({ color: 0x6b3f20, roughness: 0.88, bumpMap: leatherBump, bumpScale: 0.02 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.34, metalness: 0.78, bumpMap: metalMaps.bumpMap, bumpScale: 0.015 });
    const eyeMat = new THREE.MeshStandardMaterial({ map: getEyeballTexture(0xeab308), roughness: 0.14 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xfef9e7, roughness: 0.45 });
    flashableMaterials.push(skinMat, ragMat);

    // Hunched sculpted torso
    const torso = new THREE.Mesh(
      makeLathe([[0.15, 0], [0.22, 0.25], [0.25, 0.52], [0.16, 0.68]], 14, 1.12, 0.92),
      ragMat,
    );
    torso.position.set(0, 0.46, 0);
    torso.rotation.x = 0.18;
    torso.castShadow = true;

    // Oversized sculpted goblin cranium + brow + hooked nose + fanged jaw
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.24, 0.12);
    const cranium = new THREE.Mesh(
      makeLathe([[0.04, -0.18], [0.16, -0.12], [0.23, 0.0], [0.22, 0.14], [0.12, 0.22], [0.01, 0.24]], 18, 1.02, 1.12),
      skinMat,
    );
    cranium.castShadow = true;
    const hookedNose = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 8), skinMat);
    hookedNose.position.set(0, -0.02, 0.27);
    hookedNose.rotation.x = Math.PI * 0.62;
    headGrp.add(cranium, hookedNose);

    // Pointed swept goblin ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.42, 7), skinMat);
      ear.position.set(s * 0.34, 0.04, -0.02);
      ear.rotation.z = -s * 1.32;
      ear.rotation.y = -s * 0.28;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), eyeMat);
      eye.rotation.y = -Math.PI / 2;
      eye.position.set(s * 0.088, 0.045, 0.2);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.07, 5), toothMat);
      fang.position.set(s * 0.055, -0.1, 0.21);
      headGrp.add(ear, eye, fang);
    }

    // Scrap iron pot-helm piece & shoulder guard
    const scrapPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), steelMat);
    scrapPauldron.position.set(-0.32, 1.06, 0.04);
    detailGroup.add(scrapPauldron);

    // Articulated legs + feet
    const makeGobLeg = (x: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.5, 0);
      const mesh = new THREE.Mesh(makeLathe([[0.06, -0.46], [0.08, -0.22], [0.1, 0]], 10), skinMat);
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 4, 6), ragMat);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(0, -0.46, 0.06);
      lg.add(mesh, foot);
      return lg;
    };
    const legL = makeGobLeg(-0.15);
    const legR = makeGobLeg(0.15);

    // Arms with hands & curved jagged dagger
    const armL = new THREE.Group();
    armL.position.set(-0.3, 1.02, 0.06);
    armL.add(new THREE.Mesh(makeLathe([[0.05, -0.42], [0.065, -0.2], [0.075, 0]], 10), skinMat));

    const armR = new THREE.Group();
    armR.position.set(0.3, 1.02, 0.06);
    armR.add(new THREE.Mesh(makeLathe([[0.05, -0.42], [0.065, -0.2], [0.075, 0]], 10), skinMat));
    // Sculpted jagged goblin dagger
    const dShape = new THREE.Shape();
    dShape.moveTo(-0.04, 0);
    dShape.lineTo(-0.07, 0.35);
    dShape.lineTo(0.04, 0.65);
    dShape.lineTo(0.06, 0.25);
    dShape.lineTo(0.03, 0);
    dShape.closePath();
    const dagger = new THREE.Mesh(new THREE.ExtrudeGeometry(dShape, { depth: 0.02, bevelEnabled: false }), steelMat);
    dagger.position.set(0, -0.42, 0.08);
    dagger.rotation.x = Math.PI * 0.44;
    armR.add(dagger);

    body.add(torso, headGrp, legL, legR, armL, armR);
    limbs.push(legL, legR, armR);
  } else if (type === 'wolf') {
    // === WILD WOLF: Quadruped anatomical canine body, textured fur, muzzle, fangs, ears, 4 multi-joint legs, paws, curved tail ===
    const furTex = getWolfFurTexture();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x62748d, map: furTex, roughness: 0.84, metalness: 0.05 });
    const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x263144, map: furTex, roughness: 0.88 });
    const eyeMat = new THREE.MeshStandardMaterial({ map: getEyeballTexture(0x38bdf8), roughness: 0.1 });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    flashableMaterials.push(furMat, darkFurMat);

    // Sculpted canine ribcage -> tapered belly -> muscular haunches
    const torsoGeo = makeLathe(
      [
        [0.06, -0.78],
        [0.25, -0.62],
        [0.22, -0.25],
        [0.32, 0.22],
        [0.34, 0.54],
        [0.18, 0.74],
      ],
      16,
      0.92,
      1.05,
    );
    torsoGeo.rotateX(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, furMat);
    torso.position.set(0, 0.76, 0);
    torso.castShadow = true;

    // Thick shoulder ruff mane
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), darkFurMat);
    ruff.scale.set(1.02, 1.05, 1.12);
    ruff.position.set(0, 0.84, 0.48);

    // Sculpted wolf head + elongated snout + articulated fanged jaw + tall ears
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 0.96, 0.88);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), furMat);
    skull.scale.set(0.95, 0.92, 1.18);
    const upperSnout = new THREE.Mesh(
      makeLathe([[0.06, 0.42], [0.11, 0.22], [0.16, 0]], 10, 0.95, 0.82),
      darkFurMat,
    );
    upperSnout.rotation.x = Math.PI / 2;
    upperSnout.position.set(0, -0.02, 0.14);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
    noseTip.position.set(0, 0.01, 0.56);

    jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.09, 0.12);
    const lowerJaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 4, 8), darkFurMat);
    lowerJaw.rotation.x = Math.PI / 2;
    lowerJaw.position.set(0, -0.02, 0.2);
    jawPivot.add(lowerJaw);
    for (const s of [-1, 1]) {
      const fUp = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 5), fangMat);
      fUp.position.set(s * 0.062, -0.08, 0.42);
      fUp.rotation.x = Math.PI;
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 7), darkFurMat);
      ear.position.set(s * 0.15, 0.26, -0.05);
      ear.rotation.z = -s * 0.22;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), eyeMat);
      eye.rotation.y = -Math.PI / 2;
      eye.position.set(s * 0.125, 0.06, 0.2);
      headGrp.add(fUp, ear, eye);
    }
    headGrp.add(skull, upperSnout, noseTip, jawPivot);

    // Curved bushy wolf tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.82, -0.74);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.06, -0.34),
      new THREE.Vector3(0, -0.14, -0.68),
    ]);
    tailGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.085, 7, false), darkFurMat));

    // 4 Quadruped multi-segment legs with clawed paws
    const makeQuadLeg = (x: number, z: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.66, z);
      const upper = new THREE.Mesh(makeLathe([[0.07, -0.32], [0.105, 0]], 10), furMat);
      const lower = new THREE.Mesh(makeLathe([[0.052, -0.64], [0.068, -0.3]], 10), darkFurMat);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), darkFurMat);
      paw.scale.set(1.0, 0.6, 1.35);
      paw.position.set(0, -0.64, 0.05);
      lg.add(upper, lower, paw);
      return lg;
    };
    const fl = makeQuadLeg(-0.22, 0.48);
    const fr = makeQuadLeg(0.22, 0.48);
    const bl = makeQuadLeg(-0.22, -0.48);
    const br = makeQuadLeg(0.22, -0.48);

    body.add(torso, ruff, headGrp, tailGroup, fl, fr, bl, br);
    limbs.push(fl, fr, bl, br);
  } else if (type === 'skeleton') {
    // === SKELETON: Sculpted skull + jaw, segmented spine, individual curved TubeGeometry ribs, bone limbs, rusted blade & shield ===
    const boneTex = getWeatheredBoneTexture();
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, map: boneTex, roughness: 0.62, metalness: 0.08 });
    const rustedMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.78, bumpMap: metalMaps.bumpMap, bumpScale: 0.02 });
    const socketMat = new THREE.MeshBasicMaterial({ color: 0x09070d });
    const soulMat = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0x9333ea, emissiveIntensity: 1.5 });
    flashableMaterials.push(boneMat, rustedMat);

    // Sculpted Pelvis & Vertebral Spine
    const pelvis = new THREE.Mesh(makeLathe([[0.12, -0.06], [0.22, 0.04], [0.18, 0.14]], 12, 1.15, 0.72), boneMat);
    pelvis.position.y = 0.88;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.72, 10), boneMat);
    spine.position.y = 1.28;

    // 5 pairs of individual curved anatomical ribs!
    for (let r = 0; r < 5; r++) {
      const y = 1.14 + r * 0.11;
      const rad = 0.21 + Math.sin((r / 4) * Math.PI) * 0.06;
      for (const s of [-1, 1]) {
        const ribCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, y, -0.1),
          new THREE.Vector3(s * rad, y - 0.02, 0.02),
          new THREE.Vector3(s * 0.08, y - 0.05, 0.15),
        ]);
        body.add(new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 8, 0.022, 6, false), boneMat));
      }
    }
    const sternum = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.34, 4, 6), boneMat);
    sternum.position.set(0, 1.36, 0.15);

    // Sculpted Anatomical Skull + Cheekbones + Hollow Eye Sockets + Jaw
    const skullGrp = new THREE.Group();
    skullGrp.position.set(0, 1.84, 0.02);
    const cranium = new THREE.Mesh(
      makeLathe([[0.09, -0.08], [0.15, 0.02], [0.165, 0.12], [0.11, 0.21], [0.01, 0.23]], 16, 0.96, 1.1),
      boneMat,
    );
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.12, 10), boneMat);
    jaw.position.set(0, -0.12, 0.045);
    skullGrp.add(cranium, jaw);
    for (const s of [-1, 1]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), socketMat);
      sock.position.set(s * 0.058, 0.04, 0.14);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), soulMat);
      glow.position.set(s * 0.058, 0.04, 0.175);
      skullGrp.add(sock, glow);
    }

    // Bone Legs (Femur + Knee + Tibia)
    const makeBoneLeg = (x: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.86, 0);
      const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.42, 8), boneMat);
      femur.position.y = -0.21;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), boneMat);
      knee.position.y = -0.43;
      const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.4, 8), boneMat);
      tibia.position.y = -0.64;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.22), rustedMat);
      foot.position.set(0, -0.84, 0.05);
      lg.add(femur, knee, tibia, foot);
      return lg;
    };
    const legL = makeBoneLeg(-0.15);
    const legR = makeBoneLeg(0.15);

    const armL = new THREE.Group();
    armL.position.set(-0.34, 1.56, 0);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.08, 8), rustedMat);
    shield.rotation.z = Math.PI / 2;
    shield.position.set(-0.14, -0.32, 0.14);
    armL.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.56, 8), boneMat), shield);
    armL.children[0].position.y = -0.26;

    const armR = new THREE.Group();
    armR.position.set(0.34, 1.56, 0);
    const humerus = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.56, 8), boneMat);
    humerus.position.y = -0.26;
    const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.05, 0.035), rustedMat);
    swordBlade.position.set(0, -0.56, 0.48);
    swordBlade.rotation.x = Math.PI * 0.46;
    const swordGuard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.06), rustedMat);
    swordGuard.position.set(0, -0.54, 0.08);
    armR.add(humerus, swordGuard, swordBlade);

    body.add(pelvis, spine, sternum, skullGrp, legL, legR, armL, armR);
    limbs.push(legL, legR, armR);
  } else if (type === 'orc') {
    // === ORC: Broad muscular olive-green brute, heavy underbite jaw with tusks, spiked iron armor, massive battleaxe ===
    const orcSkinMat = new THREE.MeshStandardMaterial({
      color: 0x4b6e38,
      roughness: 0.72,
      metalness: 0.05,
      bumpMap: leatherBump,
      bumpScale: 0.025,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      metalness: 0.82,
      roughness: 0.34,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.02,
    });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4a2515, roughness: 0.85, bumpMap: leatherBump, bumpScale: 0.02 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd0, roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ map: getEyeballTexture(0xdc2626), roughness: 0.14 });
    flashableMaterials.push(orcSkinMat, ironMat);

    const torso = new THREE.Mesh(
      makeLathe([[0.22, 0], [0.3, 0.25], [0.38, 0.58], [0.32, 0.78], [0.18, 0.88]], 16, 1.2, 0.88),
      orcSkinMat,
    );
    torso.position.y = 0.84;
    torso.castShadow = true;

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 18), leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.18, 0.86, 1);
    belt.position.y = 0.92;

    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.84, 0.08);
    const head = new THREE.Mesh(
      makeLathe([[0.12, -0.14], [0.19, -0.05], [0.21, 0.08], [0.15, 0.2], [0.02, 0.22]], 16, 1.06, 1.08),
      orcSkinMat,
    );
    const heavyJaw = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.14, 10), orcSkinMat);
    heavyJaw.position.set(0, -0.11, 0.08);
    headGrp.add(head, heavyJaw);
    for (const s of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), tuskMat);
      tusk.position.set(s * 0.095, -0.06, 0.2);
      tusk.rotation.x = 0.25;
      tusk.rotation.z = -s * 0.22;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), eyeMat);
      eye.rotation.y = -Math.PI / 2;
      eye.position.set(s * 0.078, 0.04, 0.18);
      headGrp.add(tusk, eye);
    }

    // Spiked Orc Pauldrons
    for (const s of [-1, 1]) {
      const pd = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), ironMat);
      pd.position.set(s * 0.44, 1.56, 0);
      pd.rotation.z = -s * 0.42;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 6), tuskMat);
      sp.position.set(s * 0.58, 1.72, 0);
      sp.rotation.z = -s * 0.72;
      body.add(pd, sp);
    }

    const makeOrcLeg = (x: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.88, 0);
      lg.add(new THREE.Mesh(makeLathe([[0.11, -0.84], [0.13, -0.42], [0.16, 0]], 12), leatherMat));
      return lg;
    };
    const legL = makeOrcLeg(-0.22);
    const legR = makeOrcLeg(0.22);

    const armL = new THREE.Group();
    armL.position.set(-0.46, 1.54, 0);
    armL.add(new THREE.Mesh(makeLathe([[0.09, -0.68], [0.12, -0.32], [0.14, 0]], 12), orcSkinMat));

    const armR = new THREE.Group();
    armR.position.set(0.46, 1.54, 0);
    armR.add(new THREE.Mesh(makeLathe([[0.09, -0.68], [0.12, -0.32], [0.14, 0]], 12), orcSkinMat));
    // Massive double-headed orc battleaxe
    const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 1.65, 8), leatherMat);
    axeShaft.position.set(0, -0.62, 0.56);
    axeShaft.rotation.x = Math.PI * 0.44;
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, -0.34);
    axeShape.quadraticCurveTo(0.46, -0.44, 0.48, 0);
    axeShape.quadraticCurveTo(0.46, 0.44, 0, 0.34);
    axeShape.quadraticCurveTo(-0.46, 0.44, -0.48, 0);
    axeShape.quadraticCurveTo(-0.46, -0.44, 0, -0.34);
    const axeHead = new THREE.Mesh(
      new THREE.ExtrudeGeometry(axeShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.015, bevelSegments: 1 }),
      ironMat,
    );
    axeHead.position.set(0, -0.42, 1.18);
    axeHead.rotation.y = Math.PI / 2;
    armR.add(axeShaft, axeHead);

    body.add(torso, belt, headGrp, legL, legR, armL, armR);
    limbs.push(legL, legR, armR);
  } else if (type === 'golem') {
    // === GOLEM: Sculpted faceted basalt rock torso, glowing arcane crystal chest core, orbiting rock fragments, heavy fists ===
    const stoneMaps = getGolemStoneMaps();
    const basaltMat = new THREE.MeshStandardMaterial({
      color: 0x626e82,
      map: stoneMaps.map,
      bumpMap: stoneMaps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.14,
      flatShading: true,
    });
    const runeCoreMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.1,
      roughness: 0.12,
    });
    flashableMaterials.push(basaltMat);

    const upperRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), basaltMat);
    upperRock.scale.set(1.22, 1.05, 0.92);
    upperRock.position.y = 1.56;
    upperRock.castShadow = true;

    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), runeCoreMat);
    coreCrystal.position.set(0, 1.48, 0.34);

    const headRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), basaltMat);
    headRock.position.set(0, 2.28, 0.14);
    const visorRune = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.08), runeCoreMat);
    visorRune.position.set(0, 2.28, 0.42);

    // Orbiting floating rock fragments
    for (let i = 0; i < 4; i++) {
      const frag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), basaltMat);
      detailGroup.add(frag);
      orbitingRocks.push(frag);
    }

    const makePillarLeg = (x: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.98, 0);
      const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), basaltMat);
      b1.scale.set(0.95, 1.65, 1.05);
      b1.position.y = -0.45;
      lg.add(b1);
      return lg;
    };
    const legL = makePillarLeg(-0.38);
    const legR = makePillarLeg(0.38);

    const makeGolemArm = (side: -1 | 1) => {
      const ag = new THREE.Group();
      ag.position.set(side * 0.88, 1.72, 0);
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), basaltMat);
      const forearm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), basaltMat);
      forearm.scale.set(0.95, 1.45, 0.95);
      forearm.position.set(side * 0.08, -0.78, 0.1);
      ag.add(shoulder, forearm);
      return ag;
    };
    const armL = makeGolemArm(-1);
    const armR = makeGolemArm(1);

    body.add(upperRock, coreCrystal, headRock, visorRune, legL, legR, armL, armR);
    limbs.push(legL, legR, armR);
  } else if (type === 'dragon') {
    // === DRAGON: Reptilian horned head, snout, fangs, scaled neck, 4 clawed limbs, articulated segmented tail, ribbed membranous wings ===
    const scaleMaps = getDragonScaleMaps();
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0xa82428,
      map: scaleMaps.map,
      bumpMap: scaleMaps.bumpMap,
      bumpScale: 0.035,
      roughness: 0.44,
      metalness: 0.26,
    });
    const underBellyMat = new THREE.MeshStandardMaterial({ color: 0x3b1818, roughness: 0.62 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x1c171c, roughness: 0.36, metalness: 0.4 });
    const wingWebMat = new THREE.MeshStandardMaterial({
      color: 0x7c1c1e,
      emissive: 0x9a3412,
      emissiveIntensity: 0.45,
      roughness: 0.54,
      side: THREE.DoubleSide,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ map: getEyeballTexture(0xf59e0b), emissive: 0xf97316, emissiveIntensity: 0.65 });
    flashableMaterials.push(scaleMat, underBellyMat);

    // Sculpted scaled dragon body
    const torsoGeo = makeLathe(
      [[0.12, -1.0], [0.38, -0.72], [0.46, 0.0], [0.54, 0.58], [0.34, 0.96]],
      16,
      0.96,
      1.08,
    );
    torsoGeo.rotateX(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, scaleMat);
    torso.position.set(0, 1.38, 0);
    torso.castShadow = true;

    // Sinuous curved scaled neck + horned reptilian head + fanged snout
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.48, 0.78),
      new THREE.Vector3(0, 1.98, 1.12),
      new THREE.Vector3(0, 2.34, 1.48),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.22, 10, false), scaleMat);

    const headGrp = new THREE.Group();
    headGrp.position.set(0, 2.38, 1.56);
    const snout = new THREE.Mesh(makeLathe([[0.09, 0.66], [0.16, 0.32], [0.24, 0]], 12, 1.0, 0.82), scaleMat);
    snout.rotation.x = Math.PI / 2;
    headGrp.add(snout);
    for (const s of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.14, 0.12, -0.05),
        new THREE.Vector3(s * 0.26, 0.3, -0.35),
        new THREE.Vector3(s * 0.34, 0.42, -0.72),
      ]);
      headGrp.add(new THREE.Mesh(new THREE.TubeGeometry(hCurve, 10, 0.048, 7, false), hornMat));
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), eyeMat);
      eye.rotation.y = -Math.PI / 2;
      eye.position.set(s * 0.18, 0.08, 0.2);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.12, 5), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
      fang.position.set(s * 0.09, -0.08, 0.54);
      fang.rotation.x = Math.PI;
      headGrp.add(eye, fang);
    }

    // Long curved articulated scaled tail with spade tip
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.28, -0.92);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.18, -0.72),
      new THREE.Vector3(0, 0.05, -1.48),
      new THREE.Vector3(0, 0.24, -2.1),
    ]);
    tailGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.14, 8, false), scaleMat));

    // Massive ribbed dragon wings
    for (const side of [-1, 1] as const) {
      const wg = makeMembraneWing(side, 1.38, hornMat, wingWebMat);
      wg.position.set(side * 0.32, 1.66, 0.25);
      wingHalves.push(wg);
      body.add(wg);
    }

    // 4 clawed dragon limbs
    const makeDragLeg = (x: number, z: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 1.15, z);
      lg.add(new THREE.Mesh(makeLathe([[0.09, -1.1], [0.13, -0.5], [0.18, 0]], 10), underBellyMat));
      return lg;
    };
    const fl = makeDragLeg(-0.42, 0.54);
    const fr = makeDragLeg(0.42, 0.54);
    const bl = makeDragLeg(-0.42, -0.58);
    const br = makeDragLeg(0.42, -0.58);

    body.add(torso, neck, headGrp, tailGroup, fl, fr, bl, br);
    limbs.push(fl, fr, bl, br);
  } else {
    // === DEMON (ABYSSAL LORD MALAKOR): Horned supernatural demon anatomy, sculpted demon face, clawed gauntlets, membranous bat-wings, magma greatsword ===
    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d182b,
      metalness: 0.84,
      roughness: 0.26,
      clearcoat: 0.32,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.02,
    });
    const demonSkinMat = new THREE.MeshStandardMaterial({
      color: 0x3b1824,
      roughness: 0.62,
      metalness: 0.15,
      bumpMap: leatherBump,
      bumpScale: 0.02,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xdc2626,
      emissiveIntensity: 1.85,
      roughness: 0.18,
    });
    const darkGoldMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.24 });
    const demonWingMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
      roughness: 0.46,
      side: THREE.DoubleSide,
    });
    flashableMaterials.push(obsidianMat, demonSkinMat, darkGoldMat);

    // Sculpted demonic torso + pulsing magma chest heart
    const chest = new THREE.Mesh(
      makeLathe([[0.26, 0], [0.36, 0.32], [0.46, 0.72], [0.38, 0.92], [0.22, 1.02]], 18, 1.18, 0.88),
      obsidianMat,
    );
    chest.position.y = 0.94;
    chest.castShadow = true;
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), magmaMat);
    chestCore.position.set(0, 1.56, 0.38);

    // Sculpted Horned Demon Head with glowing eyes & fangs
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 2.16, 0.06);
    const demonSkull = new THREE.Mesh(
      makeLathe([[0.09, -0.18], [0.19, -0.06], [0.22, 0.08], [0.16, 0.22], [0.02, 0.25]], 16, 0.98, 1.08),
      demonSkinMat,
    );
    headGrp.add(demonSkull);
    for (const s of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.14, 0.14, 0.02),
        new THREE.Vector3(s * 0.34, 0.32, -0.06),
        new THREE.Vector3(s * 0.44, 0.62, 0.12),
      ]);
      headGrp.add(new THREE.Mesh(new THREE.TubeGeometry(hCurve, 12, 0.055, 7, false), darkGoldMat));
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      eye.position.set(s * 0.082, 0.04, 0.19);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.1, 5), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
      fang.position.set(s * 0.072, -0.12, 0.19);
      headGrp.add(eye, fang);
    }

    // Spiked Obsidian Pauldrons + Demon Wings
    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), obsidianMat);
      pauldron.position.set(side * 0.58, 1.82, 0);
      pauldron.rotation.z = -side * 0.38;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.48, 6), darkGoldMat);
      spike.position.set(side * 0.78, 2.08, 0);
      spike.rotation.z = -side * 0.62;
      body.add(pauldron, spike);

      const wg = makeMembraneWing(side, 1.05, obsidianMat, demonWingMat);
      wg.position.set(side * 0.18, 1.66, -0.34);
      wingHalves.push(wg);
      body.add(wg);
    }

    const makeDemonLeg = (x: number) => {
      const lg = new THREE.Group();
      lg.position.set(x, 0.96, 0);
      lg.add(new THREE.Mesh(makeLathe([[0.12, -0.94], [0.16, -0.45], [0.19, 0]], 12), obsidianMat));
      return lg;
    };
    const legL = makeDemonLeg(-0.24);
    const legR = makeDemonLeg(0.24);

    const armL = new THREE.Group();
    armL.position.set(-0.62, 1.72, 0);
    armL.add(new THREE.Mesh(makeLathe([[0.11, -0.76], [0.14, -0.34], [0.16, 0]], 12), obsidianMat));

    const armR = new THREE.Group();
    armR.position.set(0.62, 1.72, 0);
    armR.add(new THREE.Mesh(makeLathe([[0.11, -0.76], [0.14, -0.34], [0.16, 0]], 12), obsidianMat));
    // Sculpted jagged magma greatsword
    const bShape = new THREE.Shape();
    bShape.moveTo(-0.11, 0);
    bShape.lineTo(-0.14, 1.65);
    bShape.lineTo(0, 2.25);
    bShape.lineTo(0.14, 1.65);
    bShape.lineTo(0.11, 0);
    bShape.closePath();
    const swordBlade = new THREE.Mesh(new THREE.ExtrudeGeometry(bShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 }), magmaMat);
    swordBlade.position.set(0.06, -0.68, 0.25);
    swordBlade.rotation.x = Math.PI * 0.44;
    const swordGuard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.16), darkGoldMat);
    swordGuard.position.set(0.06, -0.68, 0.22);
    armR.add(swordGuard, swordBlade);

    // Boss crimson ground aura
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(1.42, 1.68, 28),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.04;
    root.add(aura);

    body.add(legL, legR, chest, chestCore, headGrp, armL, armR);
    limbs.push(legL, legR, armR);
  }

  if (type === 'spider') {
    const carapaceMat = new THREE.MeshStandardMaterial({
      color: 0x1c192b,
      roughness: 0.42,
      metalness: 0.22,
      bumpMap: leatherBump,
      bumpScale: 0.025,
    });
    const venomMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.35 });
    flashableMaterials.push(carapaceMat);

    const abdomen = new THREE.Mesh(
      makeLathe([[0.04, -0.58], [0.44, -0.34], [0.54, 0.02], [0.36, 0.38], [0.12, 0.5]], 14, 1.05, 0.92),
      carapaceMat,
    );
    abdomen.rotation.x = Math.PI / 2 - 0.14;
    abdomen.position.set(0, 0.72, -0.42);
    abdomen.castShadow = true;

    const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), venomMat);
    mark.scale.set(1.2, 0.32, 1.6);
    mark.position.set(0, 1.12, -0.46);
    detailGroup.add(mark);

    const thorax = new THREE.Mesh(
      makeLathe([[0.12, -0.26], [0.3, 0], [0.24, 0.28], [0.1, 0.4]], 12, 1.05, 0.85),
      carapaceMat,
    );
    thorax.rotation.x = Math.PI / 2;
    thorax.position.set(0, 0.58, 0.28);
    thorax.castShadow = true;

    for (const [ex, ey, ez, r] of [
      [-0.1, 0.68, 0.62, 0.045],
      [0.1, 0.68, 0.62, 0.045],
      [-0.19, 0.65, 0.56, 0.032],
      [0.19, 0.65, 0.56, 0.032],
      [-0.04, 0.74, 0.6, 0.026],
      [0.04, 0.74, 0.6, 0.026],
    ]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), venomMat);
      eye.position.set(ex, ey, ez);
      detailGroup.add(eye);
    }
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.26, 6), fangMat);
      fang.position.set(s * 0.11, 0.44, 0.68);
      fang.rotation.x = Math.PI * 0.88;
      fang.rotation.z = s * 0.18;
      detailGroup.add(fang);
    }

    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const legPivot = new THREE.Group();
        const zOff = 0.42 - i * 0.24;
        legPivot.position.set(side * 0.24, 0.56, zOff);
        legPivot.rotation.y = side * (0.48 - i * 0.32);

        const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.68, 6), carapaceMat);
        femur.position.set(side * 0.26, 0.2, 0);
        femur.rotation.z = -side * 0.92;
        const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.014, 0.88, 6), carapaceMat);
        tibia.position.set(side * 0.62, -0.1, 0);
        tibia.rotation.z = side * 0.36;
        legPivot.add(femur, tibia);
        body.add(legPivot);
        limbs.push(legPivot);
      }
    }
    body.add(abdomen, thorax);
  }

  // Diegetic floating 3D HP bar above monster
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y =
    type === 'dragon'
      ? 3.6
      : type === 'abyssal_lord'
        ? 3.45
        : type === 'catacomb_lord'
          ? 3.25
          : type === 'golem'
            ? 3.05
            : type === 'demon'
              ? 2.78
              : type === 'orc'
                ? 2.65
                : type === 'skeleton'
                  ? 2.35
                  : type === 'wolf' || type === 'spider'
                    ? 1.75
                    : 1.85;
  const barW = isBoss ? 2.2 : tier === 'champion' ? 1.65 : tier === 'elite' ? 1.48 : 1.32;
  const hpColor =
    tier === 'world_boss'
      ? 0xdc2626
      : tier === 'boss'
        ? 0xa855f7
        : tier === 'champion'
          ? 0xf59e0b
          : tier === 'elite'
            ? 0x38bdf8
            : 0xef4444;
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x090c12, side: THREE.DoubleSide }),
  );
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(barW - 0.08, 0.09),
    new THREE.MeshBasicMaterial({ color: hpColor, side: THREE.DoubleSide }),
  );
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBg, hpBarFill);
  root.add(hpBarGroup);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(isBoss ? 1.75 : 1.12, isBoss ? 1.75 : 1.12, isBoss ? 3.5 : 2.4, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = isBoss ? 1.75 : 1.2;
  hitProxy.userData = { entityKind: 'monster', monsterId };
  root.add(hitProxy);

  const setHitFlash = (active: boolean) => {
    if (activeGlbRig) {
      activeGlbRig.setEmissiveFlash(active ? 0xffffff : 0x000000, active ? 0.62 : 0);
      return;
    }
    for (const mat of flashableMaterials) {
      mat.emissive.setHex(active ? 0xffffff : 0x000000);
      mat.emissiveIntensity = active ? 0.85 : 0;
    }
  };

  let lodTier: 'high' | 'medium' | 'low' | 'culled' = 'high';
  const setLodTier = (tier: 'high' | 'medium' | 'low' | 'culled') => {
    lodTier = tier;
    detailGroup.visible = tier === 'high' || tier === 'medium';
    shadow.visible = tier !== 'culled';
  };

  let walkCycle = Math.random() * 6;
  let prevGlbActionTag = 'idle';

  const updateAnimation = ({
    dt,
    elapsed,
    aiState,
    dyingProgress,
    telegraphProgress,
    hpRatio,
    isEnraged = false,
    isGuarding = false,
    inFrustum = true,
    animStride = 1,
    moveSpeedRatio,
    hitReactionTimer = 0,
    hitReactionType = 'none',
    bossPhase = 1,
  }: {
    dt: number;
    elapsed: number;
    aiState: EnemyAiState;
    dyingProgress: number;
    telegraphProgress: number;
    hpRatio: number;
    isEnraged?: boolean;
    isGuarding?: boolean;
    inFrustum?: boolean;
    animStride?: 0 | 1 | 2 | 4;
    moveSpeedRatio?: number;
    hitReactionTimer?: number;
    hitReactionType?: EnemyReactionType;
    bossPhase?: 1 | 2 | 3;
  }) => {
    if (aiState === 'dead' || lodTier === 'culled' || !inFrustum) {
      root.visible = false;
      return;
    }
    root.visible = true;

    hpBarGroup.visible = aiState !== 'dying' && (hpRatio < 0.999 || isBoss || tier !== 'normal');
    const clampedHp = Math.max(0.001, Math.min(1, hpRatio));
    hpBarFill.scale.x = clampedHp;
    hpBarFill.position.x = -(1 - clampedHp) * ((barW - 0.08) / 2);

    // Tactical Shield Guard barrier & Vulnerable/Enrage/Boss-Phase status ring
    const showGuard = (aiState === 'guard' || isGuarding) && aiState !== 'dying';
    guardBarrier.visible = showGuard;
    if (showGuard) {
      guardBarrierMat.opacity = 0.34 + Math.sin(elapsed * 8) * 0.12;
      guardBarrier.scale.setScalar(0.95 + Math.sin(elapsed * 6) * 0.06);
    }

    if (aiState === 'vulnerable') {
      statusRing.visible = true;
      statusRingMat.color.setHex(0xfbbf24);
      statusRingMat.opacity = 0.55 + Math.sin(elapsed * 10) * 0.25;
      statusRing.scale.setScalar(1.0 + Math.sin(elapsed * 8) * 0.08);
    } else if (isEnraged && aiState !== 'dying') {
      statusRing.visible = true;
      statusRingMat.color.setHex(0xdc2626);
      statusRingMat.opacity = 0.42 + Math.sin(elapsed * 7) * 0.16;
      statusRing.scale.setScalar(1.04 + Math.sin(elapsed * 5) * 0.06);
    } else if (isBoss && bossPhase > 1 && aiState !== 'dying') {
      statusRing.visible = true;
      statusRingMat.color.setHex(bossPhase === 3 ? 0xdc2626 : 0xa855f7);
      statusRingMat.opacity = 0.36 + Math.sin(elapsed * 6) * 0.14;
      statusRing.scale.setScalar(1.06 + Math.sin(elapsed * 4.5) * 0.07);
    } else {
      statusRing.visible = false;
    }

    const isTelegraphing = aiState === 'telegraph' || aiState === 'charge_windup';
    const isAttacking = aiState === 'attack' || aiState === 'counter_attack';
    const isRunning =
      aiState === 'chase' ||
      aiState === 'flank' ||
      aiState === 'circle_pack' ||
      aiState === 'flee_regroup' ||
      aiState === 'ambush_retreat';
    const isWalking = aiState === 'patrol' || aiState === 'investigate' || aiState === 'return';

    const resolvedSpeedRatio =
      typeof moveSpeedRatio === 'number'
        ? Math.max(0, Math.min(1.35, moveSpeedRatio))
        : isRunning
          ? 0.92
          : isWalking
            ? 0.46
            : 0;

    const hurtStrength =
      hitReactionTimer > 0
        ? Math.min(
            1,
            hitReactionTimer *
              (hitReactionType === 'knockdown' || hitReactionType === 'stun'
                ? 2.8
                : hitReactionType === 'stagger' || hitReactionType === 'knockback'
                  ? 2.4
                  : 2.0),
          )
        : 0;

    if (activeGlbRig) {
      // Drive real rigged .GLB monster with continuous locomotion blending + LOD animation stride
      if (aiState === 'dying') {
        if (prevGlbActionTag !== 'die') {
          activeGlbRig.playAction('die', 0.1);
          prevGlbActionTag = 'die';
        }
        activeGlbRig.update(dt);
        telegraphMat.opacity = 0;
        const s = Math.max(0.15, 1 - dyingProgress * 0.5);
        glbMountGroup.scale.setScalar(s);
        return;
      }
      glbMountGroup.scale.setScalar(1);
      if (animStride === 0) return;

      const blend = computeLocomotionBlendWeights({
        speedRatio: resolvedSpeedRatio,
        actualSpeedUnitsPerSec: resolvedSpeedRatio * 5.2,
        turnDeltaRad: 0,
        isBraking: false,
        isKnockback: hitReactionType === 'knockback' || hitReactionType === 'knockdown',
        isJumping: false,
        isRecovering: aiState === 'vulnerable',
        mounted: false,
      });
      activeGlbRig.setLocomotionBlend({
        idle: blend.idle,
        walk: blend.walk,
        run: blend.run,
        timeScale: blend.playbackTimeScale,
      });

      let targetTag = 'locomotion';
      if (isTelegraphing) {
        telegraphMat.opacity = 0.4 + telegraphProgress * 0.48;
        const pulse = 0.8 + telegraphProgress * 0.35;
        telegraphRing.scale.set(pulse, pulse, 1);
        targetTag = 'telegraph';
        if (prevGlbActionTag !== targetTag) {
          activeGlbRig.triggerOneShot('skill', 0.55, 0.1, true);
        }
      } else if (aiState === 'special_cast') {
        telegraphMat.opacity = 0.35;
        targetTag = 'special_cast';
        if (prevGlbActionTag !== targetTag) {
          activeGlbRig.triggerOneShot('skill', 0.65, 0.08, false);
        }
      } else if (aiState === 'guard') {
        telegraphMat.opacity = 0;
        targetTag = 'guard';
        if (prevGlbActionTag !== targetTag) {
          activeGlbRig.triggerOneShot('defend', 0.6, 0.1, true);
        }
      } else if (aiState === 'vulnerable') {
        telegraphMat.opacity = 0;
        targetTag = 'vulnerable';
        if (prevGlbActionTag !== targetTag) {
          activeGlbRig.triggerOneShot('hit', 0.55, 0.08, true);
        }
      } else if (isAttacking) {
        telegraphMat.opacity = 0;
        targetTag = 'attack';
        if (prevGlbActionTag !== targetTag) {
          activeGlbRig.triggerOneShot('attack', 0.52, 0.07, false);
        }
      } else {
        telegraphMat.opacity = 0;
        if (
          prevGlbActionTag === 'guard' ||
          prevGlbActionTag === 'vulnerable' ||
          prevGlbActionTag === 'telegraph'
        ) {
          activeGlbRig.clearOneShot(0.14);
        }
      }
      prevGlbActionTag = targetTag;

      animDtAccum += dt;
      animFrameTick = (animFrameTick + 1) % animStride;
      if (animFrameTick === 0) {
        if (
          hurtStrength > 0.45 &&
          (hitReactionType === 'stagger' || hitReactionType === 'knockdown') &&
          prevGlbActionTag === 'locomotion'
        ) {
          activeGlbRig.triggerOneShot('hit', 0.34, 0.06, false);
        }
        activeGlbRig.update(animDtAccum);
        if (hurtStrength > 0.02 || aiState === 'vulnerable') {
          activeGlbRig.applyCombatOverlay({
            style: null,
            progress: 0,
            isStaggered: hitReactionType === 'stagger' || hitReactionType === 'knockdown' || aiState === 'vulnerable',
            hurtIntensity: Math.max(hurtStrength, aiState === 'vulnerable' ? 0.55 : 0),
          });
        }
        animDtAccum = 0;
      }
      return;
    }

    if (aiState === 'dying') {
      body.rotation.x = THREE.MathUtils.lerp(0, -Math.PI * 0.48, dyingProgress);
      body.rotation.z = 0;
      body.position.y = THREE.MathUtils.lerp(0, -0.38, dyingProgress);
      const s = Math.max(0.05, 1 - dyingProgress * 0.6);
      body.scale.set(s, s, s);
      telegraphMat.opacity = 0;
      return;
    }

    // Species-specific physical hit recoil for procedural creature rigs
    let recoilTiltX = 0;
    let recoilTiltY = 0;
    let recoilTiltZ = 0;
    let recoilSquashY = 1;
    let recoilStretchXZ = 1;

    if (hurtStrength > 0) {
      const heavyMult = hitReactionType === 'knockdown' || hitReactionType === 'knockback' ? 1.5 : 1.0;
      switch (type) {
        case 'goblin':
          recoilTiltX = -hurtStrength * 0.34 * heavyMult;
          recoilTiltZ = Math.sin(elapsed * 44) * hurtStrength * 0.24;
          recoilSquashY = 1 - hurtStrength * 0.16;
          recoilStretchXZ = 1 + hurtStrength * 0.1;
          break;
        case 'wolf':
          recoilTiltX = -hurtStrength * 0.28 * heavyMult;
          recoilTiltZ = Math.sin(elapsed * 36) * hurtStrength * 0.12;
          recoilSquashY = 1 - hurtStrength * 0.15;
          recoilStretchXZ = 1 + hurtStrength * 0.09;
          break;
        case 'skeleton':
        case 'catacomb_lord':
          recoilTiltX = -hurtStrength * 0.24 * heavyMult;
          recoilTiltY = Math.sin(elapsed * 58) * hurtStrength * 0.18;
          recoilTiltZ = Math.cos(elapsed * 52) * hurtStrength * 0.16;
          recoilSquashY = 1 - hurtStrength * 0.08;
          break;
        case 'orc':
          recoilTiltX = -hurtStrength * 0.16 * heavyMult;
          recoilTiltY = hurtStrength * 0.24;
          recoilSquashY = 1 - hurtStrength * 0.1;
          recoilStretchXZ = 1 + hurtStrength * 0.08;
          break;
        case 'spider':
          recoilTiltX = hurtStrength * 0.18;
          recoilSquashY = 1 - hurtStrength * 0.22;
          recoilStretchXZ = 1 + hurtStrength * 0.14;
          break;
        case 'golem':
          recoilTiltX = -hurtStrength * 0.1;
          recoilTiltZ = Math.sin(elapsed * 26) * hurtStrength * 0.08;
          recoilSquashY = 1 - hurtStrength * 0.05;
          break;
        case 'dragon':
        case 'abyssal_lord':
          recoilTiltX = -hurtStrength * 0.12;
          recoilTiltZ = Math.sin(elapsed * 22) * hurtStrength * 0.07;
          break;
        default:
          recoilTiltX = -hurtStrength * 0.22 * heavyMult;
          recoilTiltZ = Math.sin(elapsed * 32) * hurtStrength * 0.14;
          recoilSquashY = 1 - hurtStrength * 0.12;
          recoilStretchXZ = 1 + hurtStrength * 0.08;
          break;
      }
    }

    body.rotation.x = recoilTiltX;
    body.rotation.y = recoilTiltY;
    body.rotation.z = recoilTiltZ;
    body.scale.set(recoilStretchXZ, recoilSquashY, recoilStretchXZ);

    // Skip secondary micro-animations at far LOD distance to save CPU
    if (lodTier === 'low') {
      return;
    }

    // Dragon & Demon wings beat (flare sharply on hit)
    if (wingHalves.length === 2) {
      const freq = type === 'dragon' ? 3.4 : 2.6;
      const amp = type === 'dragon' ? 0.42 : 0.25;
      const hitFlare = hurtStrength * 0.38;
      const flap = Math.sin(elapsed * freq) * amp;
      wingHalves[0].rotation.y = 0.28 + flap + hitFlare;
      wingHalves[1].rotation.y = -0.28 - flap - hitFlare;
      if (type === 'dragon') {
        wingHalves[0].rotation.z = Math.sin(elapsed * freq) * 0.25;
        wingHalves[1].rotation.z = -Math.sin(elapsed * freq) * 0.25;
      }
    }

    // Golem orbiting stone fragments (jitter outward on impact)
    const golemOrbitBoost = hurtStrength * 0.35;
    for (let i = 0; i < orbitingRocks.length; i++) {
      const a = elapsed * (1.4 + hurtStrength * 2.2) + (i * Math.PI) / 2;
      orbitingRocks[i].position.set(
        Math.cos(a) * (1.15 + golemOrbitBoost),
        1.65 + Math.sin(elapsed * 2.5 + i) * 0.16,
        Math.sin(a) * (1.15 + golemOrbitBoost),
      );
      orbitingRocks[i].rotation.x = elapsed * 1.2 + i;
      orbitingRocks[i].rotation.y = elapsed * 1.5;
    }

    // Tail sway (wolf & dragon)
    if (tailGroup) {
      tailGroup.rotation.y = Math.sin(elapsed * (type === 'wolf' ? 4.5 : 2.2)) * 0.28;
    }
    if (jawPivot) {
      jawPivot.rotation.x =
        aiState === 'telegraph' || aiState === 'attack'
          ? 0.42
          : 0.08 + Math.sin(elapsed * 3) * 0.05 + hurtStrength * 0.42;
    }

    const moving = resolvedSpeedRatio > 0.06 || isRunning || isWalking;
    const isQuadruped = type === 'wolf' || type === 'dragon';
    const isArachnid = type === 'spider';
    const cycleRate = moving
      ? (type === 'golem' ? 3.8 : 6.4) + resolvedSpeedRatio * (type === 'golem' ? 2.4 : 5.4)
      : 2.2;
    walkCycle += dt * cycleRate;

    if (moving) {
      const strideAmp = Math.min(1, 0.45 + resolvedSpeedRatio * 0.58);
      const bob =
        type === 'dragon'
          ? Math.sin(elapsed * 3.4) * 0.22 + 0.18
          : Math.abs(Math.sin(walkCycle)) * (type === 'golem' ? 0.12 : 0.06) * strideAmp;
      body.position.y = bob;
      if (isArachnid) {
        for (let i = 0; i < limbs.length; i++) {
          limbs[i].rotation.z =
            Math.sin(walkCycle * 1.6 + i * 1.5) * 0.24 * strideAmp +
            (i % 2 === 0 ? 1 : -1) * hurtStrength * 0.28;
        }
      } else if (isQuadruped) {
        const stride = Math.sin(walkCycle) * 0.58 * strideAmp;
        if (limbs[0]) limbs[0].rotation.x = stride;
        if (limbs[1]) limbs[1].rotation.x = stride * 0.85;
        if (limbs[2]) limbs[2].rotation.x = -stride;
        if (limbs[3]) limbs[3].rotation.x = -stride * 0.85;
      } else {
        const stride = Math.sin(walkCycle) * 0.52 * strideAmp;
        if (limbs[0]) limbs[0].rotation.x = stride;
        if (limbs[1]) limbs[1].rotation.x = -stride;
      }
    } else {
      body.position.y =
        type === 'dragon'
          ? 0.14 + Math.sin(elapsed * 3.4) * 0.12
          : Math.sin(elapsed * 2.4) * 0.03;
      if (isArachnid) {
        for (let i = 0; i < limbs.length; i++) {
          limbs[i].rotation.z = Math.sin(elapsed * 2.2 + i) * 0.05;
        }
      } else {
        if (limbs[0]) limbs[0].rotation.x = THREE.MathUtils.damp(limbs[0].rotation.x, 0, 12, dt);
        if (limbs[1]) limbs[1].rotation.x = THREE.MathUtils.damp(limbs[1].rotation.x, 0, 12, dt);
        if (isQuadruped && limbs[2])
          limbs[2].rotation.x = THREE.MathUtils.damp(limbs[2].rotation.x, 0, 12, dt);
        if (isQuadruped && limbs[3])
          limbs[3].rotation.x = THREE.MathUtils.damp(limbs[3].rotation.x, 0, 12, dt);
      }
    }

    if (isTelegraphing) {
      telegraphMat.opacity = 0.4 + telegraphProgress * 0.48;
      const pulse = 0.8 + telegraphProgress * 0.35;
      telegraphRing.scale.set(pulse, pulse, 1);
      body.scale.set(1.06 * recoilStretchXZ, 0.9 * recoilSquashY, 1.06 * recoilStretchXZ);
      if (limbs[2] && !isQuadruped && !isArachnid) limbs[2].rotation.x = -1.65;
    } else if (isAttacking) {
      telegraphMat.opacity = 0;
      if (limbs[2] && !isQuadruped && !isArachnid) limbs[2].rotation.x = 0.78;
    } else if (aiState === 'guard') {
      telegraphMat.opacity = 0;
      body.scale.set(1.02 * recoilStretchXZ, 0.95 * recoilSquashY, 1.02 * recoilStretchXZ);
    } else if (aiState === 'vulnerable') {
      telegraphMat.opacity = 0;
      body.rotation.x = -0.26;
      body.scale.set(1.08, 0.88, 1.08);
    } else {
      telegraphMat.opacity = 0;
      if (limbs[2] && !isQuadruped && !isArachnid) {
        limbs[2].rotation.x = THREE.MathUtils.damp(limbs[2].rotation.x, 0, 10, dt);
      }
    }
  };

  const dispose = () => {
    disposed = true;
    if (activeGlbRig) {
      glbMountGroup.remove(activeGlbRig.root);
      activeGlbRig.dispose();
      activeGlbRig = null;
    }
  };

  return {
    root,
    body,
    hitProxy,
    telegraphRing,
    hpBarFill,
    hpBarGroup,
    setLodTier,
    setHitFlash,
    ensureGlbLoaded,
    isGlbLoaded: () => activeGlbRig !== null,
    setShadowEnabled: applyShadowFlag,
    dispose,
    updateAnimation,
  };
}
