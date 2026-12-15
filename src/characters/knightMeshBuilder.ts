import * as THREE from 'three';
import { CharacterClassId } from '../classes/classDefinitions';
import { EquipmentState } from '../equipment/equipmentSystem';
import { ITEM_CATALOG } from '../items/itemCatalog';
import {
  AnatomicalHumanoidSkeleton,
  buildAnatomicalHumanoid,
} from './anatomicalHumanoid';
import {
  CharacterAppearance,
  EquipmentTierPreview,
  getDefaultAppearanceForClass,
  HeroAnimationPreview,
  WingStyleId,
} from './characterAppearance';
import {
  getClothBumpMap,
  getHammeredMetalMaps,
  getLeatherBumpMap,
} from './characterMaterials';
import {
  getCustomClassGlb,
  GlbCharacterStats,
  GlbRigInstance,
  instantiateGlbCharacter,
  loadGlbTemplate,
  loadGlbTemplateFromBuffer,
} from './glbAssetManager';
import { ModelBoundsMetrics } from './glbFramingMath';
import { getSharedHumanoidClips } from './heroAnimationClips';
import { HERO_GLB_MANIFEST } from './modelAssetRegistry';
import {
  buildFlowingCapeRig,
  buildSculptedWingsRig,
} from './wingsAndCapeBuilder';
import { CombatActionStyle } from '../combat/combatEvents';
import { computeLocomotionBlendWeights, HeroLocomotionState } from '../combat/combatStateMachine';

export interface HeroGlbStatusEvent {
  loading: boolean;
  stats: GlbCharacterStats | null;
  bounds: ModelBoundsMetrics | null;
  error?: string;
}

/**
 * Production 3D Hero Rig supporting all 10 unlocked classes (6 Base + 4 Hybrid) via
 * real rigged PBR .GLB models + motion-captured Mixamo AnimationMixer clips, plus
 * bone-socketed weapons, 6 sculpted 3D wing styles, and custom .GLB override support.
 */
export interface HeroCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  skeleton: AnatomicalHumanoidSkeleton;
  wingsGroup: THREE.Group;
  mountGroup: THREE.Group;
  petGroup: THREE.Group;
  aegisBubble: THREE.Mesh;
  armorMeshes: THREE.Mesh[];
  applyClassAppearance: (classId: CharacterClassId, customAppearance?: CharacterAppearance) => void;
  applyCustomAppearance: (appearance: CharacterAppearance) => void;
  applyEquipmentVisuals: (
    equipment: EquipmentState,
    forcePreviewWings?: boolean,
    previewTier?: EquipmentTierPreview,
    overrideWingStyle?: WingStyleId,
  ) => void;
  playStudioPreviewClip: (clipName: HeroAnimationPreview) => void;
  triggerCombatClip: (clipName: HeroAnimationPreview, durationHintSec?: number, loopSustained?: boolean) => void;
  clearCombatClip: (fadeSeconds?: number) => void;
  getLocomotionState: () => HeroLocomotionState;
  reloadClassGlb: (classId?: CharacterClassId) => void;
  setGlbStatusListener: (listener: ((ev: HeroGlbStatusEvent) => void) | null) => void;
  dispose: () => void;
  updateAnimation: (params: {
    dt: number;
    elapsed: number;
    speedRatio: number;
    actualSpeed?: number;
    turnDeltaRad?: number;
    isBraking?: boolean;
    isKnockback?: boolean;
    isJumping?: boolean;
    isRecovering?: boolean;
    isStrafing?: boolean;
    isBackpedaling?: boolean;
    attackAnimTimer: number;
    skillAnimType: 'none' | 'cleave' | 'charge' | 'aegis' | 'judgment';
    activeCombatStyle?: CombatActionStyle | null;
    combatProgress?: number;
    isBlocking?: boolean;
    isStaggered?: boolean;
    dyingProgress?: number;
    aegisActive: boolean;
    mounted: boolean;
    hurtFlash: number;
    studioMode?: boolean;
  }) => void;
}

interface ClassArmorIdentity {
  armorStyle:
    | 'heavy_plate'
    | 'arcane_robe'
    | 'elven_light'
    | 'shadow_leather'
    | 'sacred_vestment'
    | 'ritual_robe'
    | 'battlemage_hybrid'
    | 'paladin_cathedral'
    | 'shadow_hunter_hybrid'
    | 'abyssal_plate_hybrid';
  primaryHex: number;
  secondaryHex: number;
  trimHex: number;
  capeHex: number;
  glowHex: number;
  metalness: number;
  roughness: number;
  headgearType:
    | 'knight_helm'
    | 'wizard_hat'
    | 'elven_tiara'
    | 'assassin_hood'
    | 'priest_circlet'
    | 'summoner_horns'
    | 'gladiator_crown'
    | 'paladin_helm'
    | 'ranger_hood'
    | 'abyssal_horns_helm';
  rightWeapon: 'greatsword' | 'staff' | 'dagger' | 'scepter' | 'warhammer' | 'runic_blade' | 'soul_reaver' | 'none';
  leftWeapon: 'kite_shield' | 'tower_shield' | 'longbow' | 'eclipse_bow' | 'dagger' | 'grimoire' | 'none';
  showQuiver: boolean;
  showArcaneOrb: boolean;
  showDarkSpirit: boolean;
  defaultWingStyle: WingStyleId;
}

const CLASS_IDENTITIES: Record<CharacterClassId, ClassArmorIdentity> = {
  knight: {
    armorStyle: 'heavy_plate',
    primaryHex: 0xaab7c9,
    secondaryHex: 0x263144,
    trimHex: 0xe5b85c,
    capeHex: 0x8f1d24,
    glowHex: 0x38bdf8,
    metalness: 0.88,
    roughness: 0.24,
    headgearType: 'knight_helm',
    rightWeapon: 'greatsword',
    leftWeapon: 'kite_shield',
    showQuiver: false,
    showArcaneOrb: false,
    showDarkSpirit: false,
    defaultWingStyle: 'angelic',
  },
  mage: {
    armorStyle: 'arcane_robe',
    primaryHex: 0x1d3b8b,
    secondaryHex: 0x0f1a36,
    trimHex: 0xe5b85c,
    capeHex: 0x1e40af,
    glowHex: 0x38bdf8,
    metalness: 0.16,
    roughness: 0.72,
    headgearType: 'wizard_hat',
    rightWeapon: 'staff',
    leftWeapon: 'none',
    showQuiver: false,
    showArcaneOrb: true,
    showDarkSpirit: false,
    defaultWingStyle: 'arcane',
  },
  elf: {
    armorStyle: 'elven_light',
    primaryHex: 0x0f5f47,
    secondaryHex: 0x2a332b,
    trimHex: 0xeab308,
    capeHex: 0x047857,
    glowHex: 0x34d399,
    metalness: 0.34,
    roughness: 0.56,
    headgearType: 'elven_tiara',
    rightWeapon: 'none',
    leftWeapon: 'longbow',
    showQuiver: true,
    showArcaneOrb: false,
    showDarkSpirit: false,
    defaultWingStyle: 'crystalline',
  },
  assassin: {
    armorStyle: 'shadow_leather',
    primaryHex: 0x1f1c2e,
    secondaryHex: 0x100e18,
    trimHex: 0xa855f7,
    capeHex: 0x3b0764,
    glowHex: 0xc084fc,
    metalness: 0.38,
    roughness: 0.52,
    headgearType: 'assassin_hood',
    rightWeapon: 'dagger',
    leftWeapon: 'dagger',
    showQuiver: false,
    showArcaneOrb: false,
    showDarkSpirit: false,
    defaultWingStyle: 'dark',
  },
  priest: {
    armorStyle: 'sacred_vestment',
    primaryHex: 0xeaeff5,
    secondaryHex: 0x334155,
    trimHex: 0xeab308,
    capeHex: 0xfef3c7,
    glowHex: 0xfde047,
    metalness: 0.24,
    roughness: 0.58,
    headgearType: 'priest_circlet',
    rightWeapon: 'scepter',
    leftWeapon: 'grimoire',
    showQuiver: false,
    showArcaneOrb: false,
    showDarkSpirit: false,
    defaultWingStyle: 'angelic',
  },
  summoner: {
    armorStyle: 'ritual_robe',
    primaryHex: 0x450a1c,
    secondaryHex: 0x170912,
    trimHex: 0xf43f5e,
    capeHex: 0x580b23,
    glowHex: 0xfb7185,
    metalness: 0.24,
    roughness: 0.64,
    headgearType: 'summoner_horns',
    rightWeapon: 'staff',
    leftWeapon: 'none',
    showQuiver: false,
    showArcaneOrb: false,
    showDarkSpirit: true,
    defaultWingStyle: 'demonic',
  },
  magic_gladiator: {
    armorStyle: 'battlemage_hybrid',
    primaryHex: 0x155e75,
    secondaryHex: 0x0f172a,
    trimHex: 0xfbbf24,
    capeHex: 0x0e7490,
    glowHex: 0x22d3ee,
    metalness: 0.8,
    roughness: 0.26,
    headgearType: 'gladiator_crown',
    rightWeapon: 'runic_blade',
    leftWeapon: 'none',
    showQuiver: false,
    showArcaneOrb: true,
    showDarkSpirit: false,
    defaultWingStyle: 'arcane',
  },
  paladin: {
    armorStyle: 'paladin_cathedral',
    primaryHex: 0xe7ebf2,
    secondaryHex: 0x293548,
    trimHex: 0xf59e0b,
    capeHex: 0xb45309,
    glowHex: 0xfde047,
    metalness: 0.88,
    roughness: 0.2,
    headgearType: 'paladin_helm',
    rightWeapon: 'warhammer',
    leftWeapon: 'tower_shield',
    showQuiver: false,
    showArcaneOrb: false,
    showDarkSpirit: false,
    defaultWingStyle: 'angelic',
  },
  shadow_ranger: {
    armorStyle: 'shadow_hunter_hybrid',
    primaryHex: 0x1e293b,
    secondaryHex: 0x141224,
    trimHex: 0x34d399,
    capeHex: 0x4c1d95,
    glowHex: 0xc084fc,
    metalness: 0.42,
    roughness: 0.48,
    headgearType: 'ranger_hood',
    rightWeapon: 'dagger',
    leftWeapon: 'eclipse_bow',
    showQuiver: true,
    showArcaneOrb: false,
    showDarkSpirit: false,
    defaultWingStyle: 'dark',
  },
  necromancer_knight: {
    armorStyle: 'abyssal_plate_hybrid',
    primaryHex: 0x1a1824,
    secondaryHex: 0x0c0a12,
    trimHex: 0xf43f5e,
    capeHex: 0x7f1d1d,
    glowHex: 0xfb7185,
    metalness: 0.88,
    roughness: 0.22,
    headgearType: 'abyssal_horns_helm',
    rightWeapon: 'soul_reaver',
    leftWeapon: 'none',
    showQuiver: false,
    showArcaneOrb: false,
    showDarkSpirit: true,
    defaultWingStyle: 'demonic',
  },
};

function clearGroup(g: THREE.Group) {
  while (g.children.length > 0) g.remove(g.children[0]);
}

function makeLathe(pts: [number, number][], segs = 16, sx = 1, sz = 1): THREE.BufferGeometry {
  const ordered = [...pts].sort((a, b) => a[1] - b[1]);
  const geo = new THREE.LatheGeometry(
    ordered.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y)),
    segs,
  );
  if (sx !== 1 || sz !== 1) geo.scale(sx, 1, sz);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedSword(
  variant: 'greatsword' | 'runic_blade' | 'soul_reaver',
  bladeMat: THREE.Material,
  goldMat: THREE.Material,
  leatherMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.rotation.set(Math.PI * 0.34, -0.16, -0.22);

  // Sculpted wrapped grip + pommel
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 1), goldMat);
  pommel.position.y = -0.18;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.026, 0.28, 10), leatherMat);
  g.add(pommel, grip);

  // Sculpted beveled crossguard
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.22, 0.02);
  guardShape.quadraticCurveTo(-0.13, 0.075, 0, 0.055);
  guardShape.quadraticCurveTo(0.13, 0.075, 0.22, 0.02);
  guardShape.lineTo(0.16, -0.028);
  guardShape.quadraticCurveTo(0, 0.0, -0.16, -0.028);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.009,
    bevelSegments: 2,
  });
  guardGeo.center();
  const guard = new THREE.Mesh(guardGeo, goldMat);
  guard.position.y = 0.15;
  g.add(guard);

  // Sculpted double-edged tapered blade (distinct silhouette per sword type!)
  const bShape = new THREE.Shape();
  if (variant === 'soul_reaver') {
    // Jagged curved abyssal claymore
    bShape.moveTo(-0.068, 0);
    bShape.lineTo(-0.085, 0.42);
    bShape.lineTo(-0.052, 0.52);
    bShape.lineTo(-0.088, 1.02);
    bShape.lineTo(0.015, 1.38);
    bShape.lineTo(0.08, 0.92);
    bShape.lineTo(0.052, 0.48);
    bShape.lineTo(0.072, 0);
  } else if (variant === 'runic_blade') {
    // Broad hexagonal spellblade
    bShape.moveTo(-0.074, 0);
    bShape.lineTo(-0.082, 0.98);
    bShape.lineTo(0, 1.28);
    bShape.lineTo(0.082, 0.98);
    bShape.lineTo(0.074, 0);
  } else {
    // Classic noble Valdris greatsword
    bShape.moveTo(-0.06, 0);
    bShape.lineTo(-0.05, 0.98);
    bShape.lineTo(0, 1.28);
    bShape.lineTo(0.05, 0.98);
    bShape.lineTo(0.06, 0);
  }
  bShape.closePath();
  const bGeo = new THREE.ExtrudeGeometry(bShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  bGeo.translate(0, 0.16, -0.009);
  const blade = new THREE.Mesh(bGeo, bladeMat);
  blade.castShadow = true;
  g.add(blade);

  // Central glowing rune fuller
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.94, 0.044), glowMat);
  fuller.position.set(0, 0.7, 0);
  g.add(fuller);

  return g;
}

function buildSculptedShield(
  tower: boolean,
  plateMat: THREE.Material,
  goldMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(-0.1, -0.02, 0.08);
  g.rotation.y = -Math.PI * 0.28;
  g.rotation.x = 0.08;

  const s = new THREE.Shape();
  if (tower) {
    // Cathedral arched sanctuary shield
    s.moveTo(-0.3, 0.48);
    s.quadraticCurveTo(0, 0.58, 0.3, 0.48);
    s.lineTo(0.28, -0.26);
    s.quadraticCurveTo(0, -0.58, -0.28, -0.26);
    s.closePath();
  } else {
    // Knight kite shield
    s.moveTo(-0.27, 0.38);
    s.quadraticCurveTo(0, 0.46, 0.27, 0.38);
    s.quadraticCurveTo(0.26, -0.06, 0, -0.46);
    s.quadraticCurveTo(-0.26, -0.06, -0.27, 0.38);
  }
  const plateGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.castShadow = true;
  g.add(plate);

  // Embossed golden cross emblem + central crystal boss
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.065, tower ? 0.82 : 0.64, 0.03), goldMat);
  crossV.position.set(0, 0.02, 0.052);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(tower ? 0.48 : 0.42, 0.065, 0.03), goldMat);
  crossH.position.set(0, 0.14, 0.052);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), glowMat);
  gem.position.set(0, 0.14, 0.075);
  gem.scale.set(0.85, 1.15, 0.55);
  g.add(crossV, crossH, gem);

  return g;
}

function buildSculptedStaff(
  isScepter: boolean,
  isSummoner: boolean,
  woodMat: THREE.Material,
  goldMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.rotation.x = Math.PI * 0.28;
  const h = isScepter ? 1.48 : 1.98;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, h, 10), isScepter ? goldMat : woodMat);
  shaft.position.y = h * 0.34;
  shaft.castShadow = true;
  g.add(shaft);

  const topY = h * 0.84;
  if (isSummoner) {
    // Crescent dark ritual prongs cradling crimson spirit crystal
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 20, Math.PI * 1.4), goldMat);
    crescent.position.y = topY;
    crescent.rotation.z = -Math.PI * 0.2;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
    core.position.y = topY + 0.02;
    g.add(crescent, core);
  } else if (isScepter) {
    // Sacred sun-wheel & radiant orb
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 20), goldMat);
    wheel.position.y = topY;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 4), goldMat);
      ray.position.set(Math.cos(a) * 0.24, topY + Math.sin(a) * 0.24, 0);
      ray.rotation.z = a - Math.PI / 2;
      g.add(ray);
    }
    const sun = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), glowMat);
    sun.position.y = topY;
    g.add(wheel, sun);
  } else {
    // Carved gnarled arcane wizard staff with levitating crystal & spiral filigree
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.026, 8, 22), goldMat);
    ring.position.y = topY;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 18), goldMat);
    ring2.position.y = topY;
    ring2.rotation.y = Math.PI / 2;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat);
    crystal.scale.set(0.85, 1.35, 0.85);
    crystal.position.y = topY;
    g.add(ring, ring2, crystal);
  }
  return g;
}

function buildSculptedBow(
  eclipse: boolean,
  bowMat: THREE.Material,
  goldMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(-0.04, 0.02, 0.14);
  // Sculpted recurve bow limbs via TubeGeometry
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.74, -0.14),
    new THREE.Vector3(0, -0.44, 0.16),
    new THREE.Vector3(0, 0, 0.26),
    new THREE.Vector3(0, 0.44, 0.16),
    new THREE.Vector3(0, 0.74, -0.14),
  ]);
  const bowLimb = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.028, 8, false), bowMat);
  bowLimb.castShadow = true;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8), goldMat);
  grip.position.set(0, 0, 0.26);
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.44, 6), glowMat);
  str.position.set(0, 0, -0.13);
  const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 6), glowMat);
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0, 0.28);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 4), eclipse ? glowMat : goldMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, 0, 0.76);
  g.add(bowLimb, grip, str, arrow, tip);
  return g;
}

function buildSculptedDagger(
  bladeMat: THREE.Material,
  goldMat: THREE.Material,
  leatherMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.rotation.x = Math.PI * 0.46;
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.22, 8), leatherMat);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.038, 0.05), goldMat);
  guard.position.y = 0.11;

  // Curved serrated shadow blade
  const s = new THREE.Shape();
  s.moveTo(-0.042, 0);
  s.quadraticCurveTo(-0.058, 0.34, 0.035, 0.68);
  s.quadraticCurveTo(0.055, 0.34, 0.038, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geo.translate(0, 0.12, -0.007);
  const blade = new THREE.Mesh(geo, bladeMat);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.46, 0.032), glowMat);
  edge.position.set(0.01, 0.38, 0);
  g.add(hilt, guard, blade, edge);
  return g;
}

function buildSculptedWarhammer(
  goldMat: THREE.Material,
  steelMat: THREE.Material,
  leatherMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.rotation.x = Math.PI * 0.38;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 1.56, 10), leatherMat);
  shaft.position.y = 0.56;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.18, 8), goldMat);
  collar.position.y = 1.26;

  // Beveled octagonal cathedral hammerhead
  const headGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.54, 8);
  headGeo.rotateZ(Math.PI / 2);
  const head = new THREE.Mesh(headGeo, steelMat);
  head.position.y = 1.38;
  head.castShadow = true;

  const band = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.34), goldMat);
  band.position.y = 1.38;
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.16), glowMat);
  core.position.y = 1.38;
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), goldMat);
  spike.position.y = 1.66;
  g.add(shaft, collar, head, band, core, spike);
  return g;
}

export function buildKnightCharacterRig(contactShadowTex: THREE.Texture): HeroCharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft ground contact shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  let currentClassId: CharacterClassId = 'knight';
  let currentAppearance: CharacterAppearance = getDefaultAppearanceForClass('knight');
  let lastEquipment: EquipmentState = {};
  let lastForcePreviewWings = false;
  let lastPreviewTier: EquipmentTierPreview = 'starter';
  let lastOverrideWingStyle: WingStyleId | undefined;

  const skeleton = buildAnatomicalHumanoid(currentAppearance);
  // Keep legacy procedural fallback hidden while real rigged .GLB loads
  skeleton.root.visible = false;
  bodyGroup.add(skeleton.root);

  // Primary real rigged .GLB mount container & wing/weapon sockets
  const glbMountGroup = new THREE.Group();
  glbMountGroup.name = 'HeroGlbMount';
  bodyGroup.add(glbMountGroup);

  const glbWingsRig = buildSculptedWingsRig('none');
  glbWingsRig.root.position.set(0, 1.38, -0.18);
  glbWingsRig.root.scale.setScalar(0.52);
  bodyGroup.add(glbWingsRig.root);

  let activeGlbRig: GlbRigInstance | null = null;
  let loadedGlbClassId: CharacterClassId | null = null;
  let loadRequestSeq = 0;
  let glbStatusListener: ((ev: HeroGlbStatusEvent) => void) | null = null;
  let rightHandWeaponMount: THREE.Group | null = null;
  let leftHandWeaponMount: THREE.Group | null = null;

  // Three.js AnimationMixer + Shared Skeletal Clips (fallback only)
  const mixer = new THREE.AnimationMixer(skeleton.root);
  const clips = getSharedHumanoidClips();
  const actions: Record<HeroAnimationPreview, THREE.AnimationAction> = {
    idle: mixer.clipAction(clips.idle),
    walk: mixer.clipAction(clips.walk),
    run: mixer.clipAction(clips.run),
    attack: mixer.clipAction(clips.attack),
    defend: mixer.clipAction(clips.defend),
    skill: mixer.clipAction(clips.skill),
    hit: mixer.clipAction(clips.hit),
    die: mixer.clipAction(clips.die),
    celebrate: mixer.clipAction(clips.celebrate),
    jump: mixer.clipAction(clips.jump),
  };
  let activeClipName: HeroAnimationPreview = 'idle';
  actions.idle.play();

  const crossfadeTo = (nextName: HeroAnimationPreview, fadeSec = 0.16) => {
    if (activeGlbRig) {
      activeGlbRig.playAction(nextName, fadeSec);
    }
    if (nextName === activeClipName) return;
    const prev = actions[activeClipName];
    const next = actions[nextName];
    next.reset();
    if (nextName === 'die') {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.play();
    prev.crossFadeTo(next, fadeSec, false);
    activeClipName = nextName;
  };

  // Shared PBR armor/cloth/metal materials (re-calibrated per class & equipment tier)
  const metalMaps = getHammeredMetalMaps();
  const clothBump = getClothBumpMap();
  const leatherBump = getLeatherBumpMap();

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: 0xaab7c9,
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.3,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.015,
    roughnessMap: metalMaps.roughnessMap,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: 0x263144,
    metalness: 0.55,
    roughness: 0.52,
    bumpMap: leatherBump,
    bumpScale: 0.015,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x1d3b8b,
    metalness: 0.08,
    roughness: 0.82,
    bumpMap: clothBump,
    bumpScale: 0.022,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe5b85c,
    metalness: 0.92,
    roughness: 0.18,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.01,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2417,
    metalness: 0.08,
    roughness: 0.8,
    bumpMap: leatherBump,
    bumpScale: 0.018,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.94,
    roughness: 0.14,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.3,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.14,
  });

  const armorMeshes: THREE.Mesh[] = [];

  // Flowing 3-segment Cape & 6-style Sculpted Wings attached directly to chest backSlot
  const capeRig = buildFlowingCapeRig(0x8f1d24, 0xe5b85c);
  capeRig.root.position.set(0, 0.02, -0.02);
  skeleton.backSlot.add(capeRig.root);

  const wingsRig = buildSculptedWingsRig('none');
  wingsRig.root.position.set(0, -0.02, -0.06);
  skeleton.backSlot.add(wingsRig.root);

  // Orbiting Arcane Crystal & Dark Spirit Familiar
  const arcaneOrbGroup = new THREE.Group();
  const orbCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat);
  const orbRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 8, 22), goldMat);
  orbRing.rotation.x = Math.PI / 3;
  arcaneOrbGroup.add(orbCrystal, orbRing);
  arcaneOrbGroup.visible = false;
  root.add(arcaneOrbGroup);

  const darkSpiritGroup = new THREE.Group();
  const spiritBody = new THREE.Mesh(
    makeLathe([[0.01, -0.34], [0.14, -0.14], [0.22, 0.12], [0.14, 0.3], [0.02, 0.36]], 12),
    glowMat,
  );
  const spiritRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 18), goldMat);
  spiritRing.rotation.x = Math.PI / 2;
  spiritRing.position.y = 0.24;
  darkSpiritGroup.add(spiritBody, spiritRing);
  darkSpiritGroup.visible = false;
  root.add(darkSpiritGroup);

  // Summonable Sculpted Warhorse Mount (anatomical curved torso/neck/head!)
  const mountGroup = new THREE.Group();
  const horseCoatMat = new THREE.MeshStandardMaterial({ color: 0x222836, roughness: 0.66, metalness: 0.12 });
  const horseTorso = new THREE.Mesh(
    makeLathe([[0.06, -0.92], [0.36, -0.72], [0.42, 0], [0.4, 0.68], [0.18, 0.92]], 14, 0.95, 1.05),
    horseCoatMat,
  );
  horseTorso.rotation.x = Math.PI / 2;
  horseTorso.position.set(0, 1.12, 0);
  horseTorso.castShadow = true;
  const horseNeck = new THREE.Mesh(
    makeLathe([[0.22, 0], [0.18, 0.38], [0.14, 0.72]], 12),
    horseCoatMat,
  );
  horseNeck.position.set(0, 1.24, 0.66);
  horseNeck.rotation.x = 0.56;
  const horseHead = new THREE.Mesh(
    makeLathe([[0.15, 0], [0.13, 0.28], [0.08, 0.54]], 10, 0.9, 1.1),
    secondaryMat,
  );
  horseHead.position.set(0, 1.82, 1.04);
  horseHead.rotation.x = Math.PI * 0.64;
  const horseLegs: THREE.Mesh[] = [];
  for (const [lx, lz] of [[-0.26, 0.62], [0.26, 0.62], [-0.26, -0.64], [0.26, -0.64]]) {
    const leg = new THREE.Mesh(makeLathe([[0.06, -0.46], [0.07, 0], [0.1, 0.44]], 10), horseCoatMat);
    leg.position.set(lx, 0.5, lz);
    leg.castShadow = true;
    horseLegs.push(leg);
    mountGroup.add(leg);
  }
  mountGroup.add(horseTorso, horseNeck, horseHead);
  mountGroup.visible = false;
  root.add(mountGroup);

  // Orbiting Fairy Companion Pet
  const petGroup = new THREE.Group();
  const petCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), glowMat);
  const petWingL = new THREE.Mesh(new THREE.CircleGeometry(0.2, 8), glowMat);
  petWingL.scale.set(1.2, 0.45, 1);
  petWingL.position.set(-0.2, 0.04, -0.04);
  const petWingR = petWingL.clone();
  petWingR.position.x = 0.2;
  petGroup.add(petCore, petWingL, petWingR);
  petGroup.visible = false;
  root.add(petGroup);

  // Aegis Shield Bubble
  const aegisBubbleMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.22,
    wireframe: true,
    depthWrite: false,
  });
  const aegisBubble = new THREE.Mesh(new THREE.SphereGeometry(1.48, 20, 14), aegisBubbleMat);
  aegisBubble.position.y = 1.18;
  aegisBubble.visible = false;
  root.add(aegisBubble);

  let basePrimaryEmissive = 0x000000;
  let basePrimaryEmissiveIntensity = 0;

  const makePauldron = (side: -1 | 1, style: 'gothic' | 'cathedral' | 'abyssal' | 'leather'): THREE.Group => {
    const pg = new THREE.Group();
    if (style === 'leather') {
      const pad = new THREE.Mesh(
        new THREE.SphereGeometry(0.135, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        leatherMat,
      );
      pad.scale.set(1.2, 0.82, 1.12);
      pad.position.set(side * 0.02, 0.03, 0);
      pad.rotation.z = -side * 0.35;
      pg.add(pad);
      return pg;
    }

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      primaryMat,
    );
    dome.scale.set(1.24, 0.94, 1.16);
    dome.position.set(side * 0.03, 0.03, 0);
    dome.rotation.z = -side * 0.32;
    dome.castShadow = true;
    pg.add(dome);
    armorMeshes.push(dome);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.02, 8, 18), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.y = side * 0.32;
    rim.position.set(side * 0.04, -0.02, 0);
    pg.add(rim);

    if (style === 'abyssal') {
      // Twin curved demonic shoulder spikes
      for (const zOff of [-0.05, 0.05]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 6), goldMat);
        sp.position.set(side * 0.14, 0.16, zOff);
        sp.rotation.z = -side * 0.68;
        pg.add(sp);
      }
    } else if (style === 'cathedral') {
      // Sculpted golden wing crest on pauldron
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 5), goldMat);
      crest.position.set(side * 0.09, 0.17, 0);
      crest.rotation.z = -side * 0.42;
      pg.add(crest);
    } else {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.045), goldMat);
      ridge.position.set(side * 0.05, 0.13, 0);
      ridge.rotation.z = -side * 0.32;
      pg.add(ridge);
    }
    return pg;
  };

  const rebuildModularOutfit = () => {
    const id = CLASS_IDENTITIES[currentClassId] ?? CLASS_IDENTITIES.knight;

    // Reset modular slots
    clearGroup(skeleton.chestArmorSlot);
    clearGroup(skeleton.waistSlot);
    clearGroup(skeleton.leftShoulderSlot);
    clearGroup(skeleton.rightShoulderSlot);
    clearGroup(skeleton.leftForearmSlot);
    clearGroup(skeleton.rightForearmSlot);
    clearGroup(skeleton.leftLegArmorSlot);
    clearGroup(skeleton.rightLegArmorSlot);
    clearGroup(skeleton.headgearSlot);
    clearGroup(skeleton.leftHandWeaponSlot);
    clearGroup(skeleton.rightHandWeaponSlot);
    armorMeshes.length = 0;

    // Tier visual richness (starter -> veteran -> sovereign in Forge or upgraded gear)
    const armorDef = lastEquipment.armor ? ITEM_CATALOG[lastEquipment.armor.itemId] : undefined;
    const isSovereign = lastPreviewTier === 'sovereign' || armorDef?.visualKey === 'aether_plate';
    const isVeteran = lastPreviewTier === 'veteran';

    primaryMat.color.setHex(id.primaryHex);
    primaryMat.metalness = isSovereign ? Math.min(0.95, id.metalness + 0.12) : id.metalness;
    primaryMat.roughness = isSovereign ? Math.max(0.16, id.roughness - 0.06) : id.roughness;
    basePrimaryEmissive = isSovereign ? id.glowHex : 0x000000;
    basePrimaryEmissiveIntensity = isSovereign ? 0.28 : isVeteran ? 0.1 : 0;
    primaryMat.emissive.setHex(basePrimaryEmissive);
    primaryMat.emissiveIntensity = basePrimaryEmissiveIntensity;

    secondaryMat.color.setHex(id.secondaryHex);
    clothMat.color.setHex(id.primaryHex);
    goldMat.color.setHex(isSovereign ? 0xfbbf24 : id.trimHex);
    glowMat.color.setHex(id.glowHex);
    glowMat.emissive.setHex(id.glowHex);
    aegisBubbleMat.color.setHex(id.glowHex);
    skeleton.undersuitMat.color.setHex(id.secondaryHex);
    capeRig.setColors(id.capeHex, id.trimHex);

    const style = id.armorStyle;
    const isPlate =
      style === 'heavy_plate' ||
      style === 'paladin_cathedral' ||
      style === 'abyssal_plate_hybrid' ||
      style === 'battlemage_hybrid';
    const isRobe = style === 'arcane_robe' || style === 'sacred_vestment' || style === 'ritual_robe';

    // === 1. SCULPTED CHEST ARMOR / TUNIC / ROBE ===
    if (isPlate) {
      // Sculpted anatomical breastplate hugging torso
      const cuirass = new THREE.Mesh(
        makeLathe(
          [
            [0.175, -0.02],
            [0.232, 0.14],
            [0.258, 0.29],
            [0.236, 0.39],
            [0.142, 0.44],
          ],
          18,
          1.18,
          0.83,
        ),
        primaryMat,
      );
      cuirass.castShadow = true;
      skeleton.chestArmorSlot.add(cuirass);
      armorMeshes.push(cuirass);

      // Gold sculpted gorget collar + chest V-filigree + glowing arcane/holy chest crest
      const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 8, 20), goldMat);
      gorget.rotation.x = Math.PI / 2;
      gorget.position.set(0, 0.42, 0.01);
      const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), glowMat);
      chestGem.position.set(0, 0.27, 0.215);
      chestGem.scale.set(0.85, 1.35, 0.45);
      skeleton.chestArmorSlot.add(gorget, chestGem);

      // Unique Hybrid Geometry Additions (NOT simple recolors!)
      if (style === 'battlemage_hybrid') {
        // Asymmetric diagonal arcane sash over breastplate + spell-coat lower drape
        const sash = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.036, 8, 22), clothMat);
        sash.position.set(0, 0.24, 0.01);
        sash.rotation.set(0.15, 0.4, 0.68);
        skeleton.chestArmorSlot.add(sash);
      } else if (style === 'abyssal_plate_hybrid') {
        // Sculpted obsidian bone rib-straps across chest
        for (const ry of [0.16, 0.26, 0.35]) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.018, 6, 16, Math.PI), goldMat);
          rib.rotation.x = Math.PI / 2;
          rib.position.set(0, ry, 0.02);
          skeleton.chestArmorSlot.add(rib);
        }
      } else if (style === 'paladin_cathedral') {
        // Embossed golden sunburst plate on chest
        const sunPlate = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 8, 16), goldMat);
        sunPlate.position.set(0, 0.27, 0.205);
        skeleton.chestArmorSlot.add(sunPlate);
      }
    } else if (isRobe) {
      // Sculpted layered ceremonial / arcane upper robe + ornate embroidered collar & stole
      const robeTop = new THREE.Mesh(
        makeLathe(
          [
            [0.18, -0.02],
            [0.222, 0.14],
            [0.248, 0.29],
            [0.23, 0.39],
            [0.145, 0.44],
          ],
          18,
          1.16,
          0.82,
        ),
        clothMat,
      );
      robeTop.castShadow = true;
      skeleton.chestArmorSlot.add(robeTop);

      // Ornate gold cathedral/arcane mantle & twin front stole panels
      const mantle = new THREE.Mesh(
        makeLathe([[0.285, 0.26], [0.26, 0.38], [0.145, 0.44]], 18, 1.15, 0.88),
        goldMat,
      );
      skeleton.chestArmorSlot.add(mantle);

      if (style === 'ritual_robe') {
        // High gothic flared ritual collar behind neck
        const collarArc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.17, 0.24, 14, 1, true, Math.PI * 0.65, Math.PI * 0.7),
          clothMat,
        );
        collarArc.position.set(0, 0.5, -0.02);
        skeleton.chestArmorSlot.add(collarArc);
      }
      const amulet = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), glowMat);
      amulet.position.set(0, 0.3, 0.205);
      skeleton.chestArmorSlot.add(amulet);
    } else {
      // Light sculpted leather / elven leaf cuirass / shadow stalker vest
      const vest = new THREE.Mesh(
        makeLathe(
          [
            [0.17, -0.01],
            [0.215, 0.14],
            [0.24, 0.29],
            [0.22, 0.39],
            [0.132, 0.43],
          ],
          18,
          1.15,
          0.8,
        ),
        primaryMat,
      );
      vest.castShadow = true;
      skeleton.chestArmorSlot.add(vest);
      // Crossed leather bandolier strap with metal clasp
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.024, 6, 20), leatherMat);
      strap.position.set(0, 0.22, 0.01);
      strap.rotation.set(0.12, 0.32, 0.65);
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldMat);
      clasp.position.set(0, 0.26, 0.2);
      skeleton.chestArmorSlot.add(strap, clasp);
    }

    // === 2. BELT, TASSETS, OR FLOWING LOWER ROBE SKIRT ===
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.032, 8, 22), leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.18, 0.84, 1);
    belt.position.y = 0.08;
    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 0), goldMat);
    buckle.position.set(0, 0.08, 0.175);
    buckle.scale.set(1.2, 0.9, 0.45);
    skeleton.waistSlot.add(belt, buckle);

    if (isRobe) {
      // Sculpted flowing full-length robe skirt (open slightly at front hem so boots show when walking)
      const skirt = new THREE.Mesh(
        makeLathe(
          [
            [0.37, -0.78],
            [0.31, -0.45],
            [0.23, -0.14],
            [0.195, 0.08],
          ],
          20,
          1.12,
          0.88,
        ),
        clothMat,
      );
      skirt.castShadow = true;
      const hemRing = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.018, 8, 22), goldMat);
      hemRing.rotation.x = Math.PI / 2;
      hemRing.scale.set(1.12, 0.88, 1);
      hemRing.position.y = -0.76;
      skeleton.waistSlot.add(skirt, hemRing);
    } else if (style === 'battlemage_hybrid' || style === 'paladin_cathedral' || style === 'abyssal_plate_hybrid') {
      // Sculpted armored battle-tabard + flanking hip tassets
      const tabardGeo = new THREE.BoxGeometry(0.24, 0.62, 0.028);
      const tabardF = new THREE.Mesh(tabardGeo, style === 'paladin_cathedral' ? goldMat : clothMat);
      tabardF.position.set(0, -0.24, 0.175);
      tabardF.rotation.x = -0.06;
      const tabardB = tabardF.clone();
      tabardB.position.z = -0.165;
      tabardB.rotation.x = 0.08;
      skeleton.waistSlot.add(tabardF, tabardB);
      for (const s of [-1, 1]) {
        const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.24), primaryMat);
        tasset.position.set(s * 0.23, -0.12, 0);
        tasset.rotation.z = s * 0.16;
        skeleton.waistSlot.add(tasset);
      }
    } else {
      // Armored hip tassets / elven split skirt
      for (const s of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.04), isPlate ? primaryMat : secondaryMat);
        panel.position.set(s * 0.13, -0.12, 0.155);
        panel.rotation.x = -0.08;
        skeleton.waistSlot.add(panel);
      }
    }

    // === 3. PAULDRONS, VAMBRACES / GAUNTLETS & GREAVES ===
    if (style === 'heavy_plate') {
      skeleton.leftShoulderSlot.add(makePauldron(-1, 'gothic'));
      skeleton.rightShoulderSlot.add(makePauldron(1, 'gothic'));
    } else if (style === 'paladin_cathedral') {
      skeleton.leftShoulderSlot.add(makePauldron(-1, 'cathedral'));
      skeleton.rightShoulderSlot.add(makePauldron(1, 'cathedral'));
    } else if (style === 'abyssal_plate_hybrid') {
      skeleton.leftShoulderSlot.add(makePauldron(-1, 'abyssal'));
      skeleton.rightShoulderSlot.add(makePauldron(1, 'abyssal'));
    } else if (style === 'battlemage_hybrid') {
      // Asymmetric hybrid signature: Heavy steel pauldron on sword arm, lighter arcane shoulder on off-arm!
      skeleton.rightShoulderSlot.add(makePauldron(1, 'gothic'));
      skeleton.leftShoulderSlot.add(makePauldron(-1, 'leather'));
    } else if (style === 'elven_light' || style === 'shadow_leather' || style === 'shadow_hunter_hybrid') {
      skeleton.leftShoulderSlot.add(makePauldron(-1, 'leather'));
      skeleton.rightShoulderSlot.add(makePauldron(1, 'leather'));
    }

    // Sculpted forearm gauntlets / vambraces & leg greaves
    for (const [fSlot, lSlot] of [
      [skeleton.leftForearmSlot, skeleton.leftLegArmorSlot],
      [skeleton.rightForearmSlot, skeleton.rightLegArmorSlot],
    ] as const) {
      const vambrace = new THREE.Mesh(
        makeLathe([[0.068, -0.04], [0.064, -0.14], [0.052, -0.25]], 12),
        isPlate ? primaryMat : leatherMat,
      );
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 6, 14), goldMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.24;
      fSlot.add(vambrace, cuff);

      if (!isRobe) {
        const greave = new THREE.Mesh(
          makeLathe([[0.084, -0.02], [0.088, -0.14], [0.068, -0.34], [0.062, -0.4]], 12),
          isPlate ? primaryMat : leatherMat,
        );
        const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.064, 0), goldMat);
        knee.position.set(0, -0.02, 0.075);
        knee.scale.set(1.0, 1.15, 0.55);
        lSlot.add(greave, knee);
      }
    }

    // === 4. HEADGEAR (Respects showHelm so user can always admire sculpted human face!) ===
    if (currentAppearance.showHelm) {
      const hg = id.headgearType;
      if (hg === 'knight_helm' || hg === 'paladin_helm' || hg === 'abyssal_horns_helm') {
        // Open-face sculpted medieval bascinet/barbute crown so eyes & lower face stay visible & expressive!
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.172, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
          primaryMat,
        );
        dome.position.set(0, 0.055, -0.005);
        dome.castShadow = true;
        const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.022, 8, 22), goldMat);
        browBand.rotation.x = Math.PI / 2;
        browBand.position.set(0, 0.082, 0);
        const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.028), goldMat);
        nasal.position.set(0, 0.036, 0.174);
        skeleton.headgearSlot.add(dome, browBand, nasal);

        if (hg === 'paladin_helm') {
          const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 24), glowMat);
          halo.rotation.x = Math.PI / 2;
          halo.position.set(0, 0.28, -0.04);
          skeleton.headgearSlot.add(halo);
        } else if (hg === 'abyssal_horns_helm') {
          for (const s of [-1, 1]) {
            const hCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(s * 0.13, 0.12, 0.02),
              new THREE.Vector3(s * 0.24, 0.22, -0.02),
              new THREE.Vector3(s * 0.28, 0.38, 0.06),
            ]);
            skeleton.headgearSlot.add(new THREE.Mesh(new THREE.TubeGeometry(hCurve, 10, 0.024, 7, false), goldMat));
          }
        } else {
          // Noble crest plume
          const plume = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 8), clothMat);
          plume.position.set(0, 0.24, -0.08);
          plume.rotation.x = -0.6;
          skeleton.headgearSlot.add(plume);
        }
      } else if (hg === 'wizard_hat') {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.028, 22), clothMat);
        brim.position.set(0, 0.15, -0.01);
        brim.rotation.x = -0.12;
        const cone = new THREE.Mesh(
          makeLathe([[0.18, 0], [0.14, 0.18], [0.08, 0.36], [0.01, 0.56]], 16),
          clothMat,
        );
        cone.position.set(0, 0.16, -0.03);
        cone.rotation.x = -0.22;
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.02, 8, 22), goldMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 0.175, -0.01);
        skeleton.headgearSlot.add(brim, cone, band);
      } else if (hg === 'elven_tiara' || hg === 'gladiator_crown' || hg === 'priest_circlet') {
        const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.016, 8, 24), goldMat);
        circlet.rotation.x = Math.PI / 2;
        circlet.position.set(0, 0.105, 0.005);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), glowMat);
        gem.position.set(0, 0.135, 0.168);
        skeleton.headgearSlot.add(circlet, gem);
        if (hg === 'priest_circlet') {
          const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 24), glowMat);
          halo.rotation.x = Math.PI / 2;
          halo.position.set(0, 0.28, -0.04);
          skeleton.headgearSlot.add(halo);
        }
      } else if (hg === 'assassin_hood' || hg === 'ranger_hood') {
        // Sculpted open-front shadow cowl framing the face cleanly
        const hoodBack = new THREE.Mesh(
          new THREE.SphereGeometry(0.195, 16, 14, Math.PI * 0.2, Math.PI * 1.6, 0, Math.PI * 0.72),
          clothMat,
        );
        hoodBack.rotation.y = Math.PI * 0.5;
        hoodBack.position.set(0, 0.04, -0.02);
        const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.018, 8, 20), goldMat);
        hoodRim.position.set(0, 0.035, 0.085);
        skeleton.headgearSlot.add(hoodBack, hoodRim);
      } else if (hg === 'summoner_horns') {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.016, 8, 22), goldMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 0.105, 0);
        skeleton.headgearSlot.add(band);
        for (const s of [-1, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(s * 0.11, 0.12, 0.04),
            new THREE.Vector3(s * 0.2, 0.24, -0.02),
            new THREE.Vector3(s * 0.16, 0.36, -0.1),
          ]);
          skeleton.headgearSlot.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.024, 7, false), secondaryMat));
        }
      }
    }

    // === 5. WEAPONS & OFFHANDS ===
    const weaponDef = lastEquipment.weapon ? ITEM_CATALOG[lastEquipment.weapon.itemId] : undefined;
    const upg = lastEquipment.weapon?.upgradeLevel ?? 0;
    if (weaponDef?.visualKey === 'crimson_blade' || isSovereign) {
      bladeMat.color.setHex(isSovereign ? 0xfef3c7 : 0xfecaca);
      bladeMat.emissive.setHex(isSovereign ? id.glowHex : 0xdc2626);
      bladeMat.emissiveIntensity = 0.75 + upg * 0.1;
    } else {
      bladeMat.color.setHex(0xe2e8f0);
      bladeMat.emissive.setHex(upg > 0 ? 0xf59e0b : id.glowHex);
      bladeMat.emissiveIntensity = 0.28 + upg * 0.12;
    }

    if (id.rightWeapon === 'greatsword' || id.rightWeapon === 'runic_blade' || id.rightWeapon === 'soul_reaver') {
      skeleton.rightHandWeaponSlot.add(
        buildSculptedSword(id.rightWeapon, bladeMat, goldMat, leatherMat, glowMat),
      );
    } else if (id.rightWeapon === 'staff' || id.rightWeapon === 'scepter') {
      skeleton.rightHandWeaponSlot.add(
        buildSculptedStaff(
          id.rightWeapon === 'scepter',
          currentClassId === 'summoner',
          leatherMat,
          goldMat,
          glowMat,
        ),
      );
    } else if (id.rightWeapon === 'dagger') {
      skeleton.rightHandWeaponSlot.add(buildSculptedDagger(bladeMat, goldMat, leatherMat, glowMat));
    } else if (id.rightWeapon === 'warhammer') {
      skeleton.rightHandWeaponSlot.add(buildSculptedWarhammer(goldMat, primaryMat, leatherMat, glowMat));
    }

    if (id.leftWeapon === 'kite_shield' || id.leftWeapon === 'tower_shield') {
      skeleton.leftHandWeaponSlot.add(
        buildSculptedShield(id.leftWeapon === 'tower_shield', secondaryMat, goldMat, glowMat),
      );
    } else if (id.leftWeapon === 'longbow' || id.leftWeapon === 'eclipse_bow') {
      skeleton.leftHandWeaponSlot.add(
        buildSculptedBow(id.leftWeapon === 'eclipse_bow', leatherMat, goldMat, glowMat),
      );
    } else if (id.leftWeapon === 'dagger') {
      skeleton.leftHandWeaponSlot.add(buildSculptedDagger(bladeMat, goldMat, leatherMat, glowMat));
    } else if (id.leftWeapon === 'grimoire') {
      const book = new THREE.Group();
      book.position.set(-0.04, 0.04, 0.12);
      book.rotation.set(0.4, 0.3, 0);
      book.add(
        new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.06), goldMat),
        new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.075), new THREE.MeshBasicMaterial({ color: 0xfef3c7 })),
      );
      skeleton.leftHandWeaponSlot.add(book);
    }

    // Back Quiver for archers
    if (id.showQuiver) {
      const quiver = new THREE.Group();
      quiver.position.set(0.14, 0.02, -0.05);
      quiver.rotation.z = -0.34;
      quiver.add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.62, 10), leatherMat),
        new THREE.Mesh(new THREE.ConeGeometry(0.076, 0.16, 6), glowMat),
      );
      quiver.children[1].position.y = 0.36;
      skeleton.chestArmorSlot.add(quiver);
    }

    arcaneOrbGroup.visible = id.showArcaneOrb;
    darkSpiritGroup.visible = id.showDarkSpirit;

    // Cape, Wings, Pet visibility
    capeRig.root.visible = currentAppearance.showCape && (Boolean(lastEquipment.cape) || true);
    const resolvedWingStyle: WingStyleId =
      lastOverrideWingStyle !== undefined
        ? lastOverrideWingStyle
        : lastForcePreviewWings || Boolean(lastEquipment.wings)
          ? currentAppearance.wingStyle !== 'none'
            ? currentAppearance.wingStyle
            : id.defaultWingStyle
          : currentAppearance.wingStyle;
    wingsRig.setWingStyle(resolvedWingStyle);
    glbWingsRig.setWingStyle(resolvedWingStyle);
    petGroup.visible = Boolean(lastEquipment.pet);

    // Sync helmet visibility & proportioned bone-socketed weapons on active GLB rig
    if (activeGlbRig) {
      activeGlbRig.setHelmetVisible(currentAppearance.showHelm);
      const manifestEntry = HERO_GLB_MANIFEST[currentClassId] ?? HERO_GLB_MANIFEST.knight;
      if (rightHandWeaponMount) {
        clearGroup(rightHandWeaponMount);
        if (!manifestEntry.hasBuiltInWeapon && !activeGlbRig.stats.isCustomUpload) {
          if (id.rightWeapon === 'greatsword' || id.rightWeapon === 'runic_blade' || id.rightWeapon === 'soul_reaver') {
            const sword = buildSculptedSword(id.rightWeapon, bladeMat, goldMat, leatherMat, glowMat);
            // Proportioned realistic medieval longsword/greatsword cleared from thigh & cape
            sword.scale.setScalar(0.66);
            sword.rotation.set(Math.PI * 0.48, 0.14, -Math.PI * 0.45);
            sword.position.set(0.075, 0.045, 0.03);
            rightHandWeaponMount.add(sword);
          } else if (id.rightWeapon === 'warhammer') {
            const hammer = buildSculptedWarhammer(goldMat, primaryMat, leatherMat, glowMat);
            hammer.scale.setScalar(0.64);
            hammer.rotation.set(Math.PI * 0.48, 0.12, -Math.PI * 0.44);
            hammer.position.set(0.068, 0.045, 0.03);
            rightHandWeaponMount.add(hammer);
          } else if (id.rightWeapon === 'staff' || id.rightWeapon === 'scepter') {
            const staff = buildSculptedStaff(
              id.rightWeapon === 'scepter',
              currentClassId === 'summoner',
              leatherMat,
              goldMat,
              glowMat,
            );
            staff.scale.setScalar(0.76);
            staff.rotation.set(Math.PI * 0.46, 0.06, -Math.PI * 0.45);
            staff.position.set(0.065, 0.045, 0.03);
            rightHandWeaponMount.add(staff);
          } else if (id.rightWeapon === 'dagger') {
            const dag = buildSculptedDagger(bladeMat, goldMat, leatherMat, glowMat);
            dag.scale.setScalar(0.72);
            dag.rotation.set(Math.PI * 0.46, 0.05, -Math.PI * 0.45);
            dag.position.set(0.042, 0.03, 0.02);
            rightHandWeaponMount.add(dag);
          }
        }
      }
      if (leftHandWeaponMount) {
        clearGroup(leftHandWeaponMount);
        if (!manifestEntry.hasBuiltInWeapon && !activeGlbRig.stats.isCustomUpload) {
          if (id.leftWeapon === 'grimoire') {
            const book = new THREE.Group();
            book.scale.setScalar(0.72);
            book.position.set(-0.05, 0.04, 0.05);
            book.add(
              new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.05), goldMat),
              new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.065), new THREE.MeshBasicMaterial({ color: 0xfef3c7 })),
            );
            leftHandWeaponMount.add(book);
          } else if (id.leftWeapon === 'kite_shield' || id.leftWeapon === 'tower_shield') {
            const shield = buildSculptedShield(id.leftWeapon === 'tower_shield', secondaryMat, goldMat, glowMat);
            shield.scale.setScalar(0.68);
            shield.rotation.set(0.18, Math.PI * 0.5, 0.12);
            shield.position.set(-0.072, 0.03, 0.055);
            leftHandWeaponMount.add(shield);
          } else if (id.leftWeapon === 'longbow' || id.leftWeapon === 'eclipse_bow') {
            const bow = buildSculptedBow(id.leftWeapon === 'eclipse_bow', leatherMat, goldMat, glowMat);
            bow.scale.setScalar(0.72);
            bow.rotation.set(Math.PI * 0.48, -0.06, Math.PI * 0.46);
            bow.position.set(-0.042, 0.04, 0.045);
            leftHandWeaponMount.add(bow);
          } else if (id.leftWeapon === 'dagger') {
            const dag = buildSculptedDagger(bladeMat, goldMat, leatherMat, glowMat);
            dag.scale.setScalar(0.72);
            dag.rotation.set(Math.PI * 0.46, -0.05, Math.PI * 0.45);
            dag.position.set(-0.042, 0.03, 0.02);
            leftHandWeaponMount.add(dag);
          }
        }
      }
    }
  };

  const loadClassGlb = (classId: CharacterClassId, forceReload = false) => {
    if (!forceReload && loadedGlbClassId === classId && activeGlbRig) {
      glbStatusListener?.({
        loading: false,
        stats: activeGlbRig.stats,
        bounds: activeGlbRig.bounds,
      });
      return;
    }

    const reqId = ++loadRequestSeq;
    const manifestEntry = HERO_GLB_MANIFEST[classId] ?? HERO_GLB_MANIFEST.knight;
    glbStatusListener?.({ loading: true, stats: null, bounds: null });

    void (async () => {
      try {
        const custom = await getCustomClassGlb(classId);
        const template = custom
          ? await loadGlbTemplateFromBuffer(`custom://${classId}`, custom.buffer.slice(0))
          : await loadGlbTemplate(manifestEntry.glbPath);

        if (reqId !== loadRequestSeq) return;

        const instance = await instantiateGlbCharacter(template, {
          targetHeight: manifestEntry.targetHeight,
          role: 'hero',
          classOrMonsterId: classId,
          sourceLabel: custom ? `Personalizado: ${custom.fileName}` : manifestEntry.sourceAssetName,
          isCustomUpload: Boolean(custom),
          castShadow: true,
        });

        if (reqId !== loadRequestSeq) {
          instance.dispose();
          return;
        }

        // Swap cleanly
        if (activeGlbRig) {
          glbMountGroup.remove(activeGlbRig.root);
          activeGlbRig.dispose();
        }
        rightHandWeaponMount = null;
        leftHandWeaponMount = null;

        activeGlbRig = instance;
        loadedGlbClassId = classId;
        glbMountGroup.add(instance.root);
        skeleton.root.visible = false;

        // Create scale-compensated weapon sockets on real Mixamo hand bones
        if (instance.rightHandBone) {
          instance.root.updateMatrixWorld(true);
          const ws = new THREE.Vector3();
          instance.rightHandBone.getWorldScale(ws);
          const invScale = 1 / Math.max(0.0005, ws.x);
          rightHandWeaponMount = new THREE.Group();
          rightHandWeaponMount.name = 'ValdrisRightHandSocket';
          rightHandWeaponMount.scale.setScalar(invScale);
          instance.rightHandBone.add(rightHandWeaponMount);
        }
        if (instance.leftHandBone) {
          instance.root.updateMatrixWorld(true);
          const ws = new THREE.Vector3();
          instance.leftHandBone.getWorldScale(ws);
          const invScale = 1 / Math.max(0.0005, ws.x);
          leftHandWeaponMount = new THREE.Group();
          leftHandWeaponMount.name = 'ValdrisLeftHandSocket';
          leftHandWeaponMount.scale.setScalar(invScale);
          instance.leftHandBone.add(leftHandWeaponMount);
        }

        // Position back wings cleanly at this GLB's shoulder height
        glbWingsRig.root.position.set(0, instance.bounds.height * 0.74, -0.17);

        // Immediately sync animation, helmet visibility, and weapon sockets
        instance.playAction(activeClipName, 0.05);
        rebuildModularOutfit();

        glbStatusListener?.({
          loading: false,
          stats: instance.stats,
          bounds: instance.bounds,
        });
      } catch (err) {
        if (reqId !== loadRequestSeq) return;
        // Fallback cleanly only if GLB fetch/parse truly fails
        skeleton.root.visible = true;
        glbStatusListener?.({
          loading: false,
          stats: null,
          bounds: null,
          error: err instanceof Error ? err.message : 'No se pudo cargar el modelo GLB',
        });
      }
    })();
  };

  const applyClassAppearance = (classId: CharacterClassId, customAppearance?: CharacterAppearance) => {
    const classChanged = classId !== currentClassId;
    currentClassId = classId;
    if (customAppearance) {
      currentAppearance = { ...customAppearance };
      skeleton.applyAppearance(currentAppearance);
    }
    rebuildModularOutfit();
    if (classChanged || !activeGlbRig) {
      loadClassGlb(classId, false);
    }
  };

  const applyCustomAppearance = (appearance: CharacterAppearance) => {
    currentAppearance = { ...appearance };
    skeleton.applyAppearance(currentAppearance);
    rebuildModularOutfit();
  };

  const applyEquipmentVisuals = (
    equipment: EquipmentState,
    forcePreviewWings = false,
    previewTier: EquipmentTierPreview = 'starter',
    overrideWingStyle?: WingStyleId,
  ) => {
    lastEquipment = equipment;
    lastForcePreviewWings = forcePreviewWings;
    lastPreviewTier = previewTier;
    lastOverrideWingStyle = overrideWingStyle;
    rebuildModularOutfit();
  };

  const playStudioPreviewClip = (clipName: HeroAnimationPreview) => {
    crossfadeTo(clipName, 0.18);
  };

  let currentLocomotionState: HeroLocomotionState = 'idle';
  let deathClipTriggered = false;

  const triggerCombatClip = (
    clipName: HeroAnimationPreview,
    durationHintSec?: number,
    loopSustained = false,
  ) => {
    if (activeGlbRig) {
      activeGlbRig.triggerOneShot(clipName, durationHintSec, 0.07, loopSustained);
    } else {
      crossfadeTo(clipName, 0.08);
    }
  };

  const clearCombatClip = (fadeSeconds = 0.12) => {
    if (activeGlbRig) {
      activeGlbRig.clearOneShot(fadeSeconds);
    }
  };

  const reloadClassGlb = (classId?: CharacterClassId) => {
    const target = classId ?? currentClassId;
    currentClassId = target;
    loadClassGlb(target, true);
  };

  const setGlbStatusListener = (listener: ((ev: HeroGlbStatusEvent) => void) | null) => {
    glbStatusListener = listener;
    if (listener && activeGlbRig) {
      listener({
        loading: false,
        stats: activeGlbRig.stats,
        bounds: activeGlbRig.bounds,
      });
    }
  };

  const dispose = () => {
    loadRequestSeq += 1;
    if (activeGlbRig) {
      glbMountGroup.remove(activeGlbRig.root);
      activeGlbRig.dispose();
      activeGlbRig = null;
    }
    mixer.stopAllAction();
  };

  rebuildModularOutfit();
  loadClassGlb(currentClassId, false);

  let gallopPhase = 0;

  const updateAnimation = ({
    dt,
    elapsed,
    speedRatio,
    actualSpeed,
    turnDeltaRad = 0,
    isBraking = false,
    isKnockback = false,
    isJumping = false,
    isRecovering = false,
    isStrafing = false,
    isBackpedaling = false,
    attackAnimTimer,
    skillAnimType,
    activeCombatStyle = null,
    combatProgress = 0,
    isBlocking = false,
    isStaggered = false,
    dyingProgress = 0,
    aegisActive,
    mounted,
    hurtFlash,
    studioMode = false,
  }: {
    dt: number;
    elapsed: number;
    speedRatio: number;
    actualSpeed?: number;
    turnDeltaRad?: number;
    isBraking?: boolean;
    isKnockback?: boolean;
    isJumping?: boolean;
    isRecovering?: boolean;
    isStrafing?: boolean;
    isBackpedaling?: boolean;
    attackAnimTimer: number;
    skillAnimType: 'none' | 'cleave' | 'charge' | 'aegis' | 'judgment';
    activeCombatStyle?: CombatActionStyle | null;
    combatProgress?: number;
    isBlocking?: boolean;
    isStaggered?: boolean;
    dyingProgress?: number;
    aegisActive: boolean;
    mounted: boolean;
    hurtFlash: number;
    studioMode?: boolean;
  }) => {
    const resolvedActualSpeed = actualSpeed ?? speedRatio * 6.5;
    const loco = computeLocomotionBlendWeights({
      speedRatio,
      actualSpeedUnitsPerSec: resolvedActualSpeed,
      turnDeltaRad,
      isBraking,
      isKnockback,
      isJumping,
      isRecovering,
      isStrafing,
      isBackpedaling,
      mounted,
    });
    currentLocomotionState = loco.locomotionState;

    if (!studioMode) {
      if (dyingProgress > 0) {
        if (!deathClipTriggered) {
          deathClipTriggered = true;
          triggerCombatClip('die', 0.9, false);
        }
      } else {
        deathClipTriggered = false;
        if (activeGlbRig) {
          activeGlbRig.setLocomotionBlend(
            {
              idle: loco.idle,
              walk: loco.walk,
              run: loco.run,
              timeScale: loco.playbackTimeScale,
              locomotionState: loco.locomotionState,
            },
            dt,
          );
        } else {
          if (attackAnimTimer > 0) {
            crossfadeTo(skillAnimType !== 'none' ? 'skill' : 'attack', 0.08);
          } else if (isBlocking) {
            crossfadeTo('defend', 0.1);
          } else if (isJumping) {
            crossfadeTo('jump', 0.08);
          } else if (hurtFlash > 0.24 || isStaggered) {
            crossfadeTo('hit', 0.06);
          } else if (loco.run > 0.55 && !mounted) {
            crossfadeTo('run', 0.14);
            actions.run.setEffectiveTimeScale(loco.playbackTimeScale);
          } else if (loco.walk > 0.2 && !mounted) {
            crossfadeTo('walk', 0.14);
            actions.walk.setEffectiveTimeScale(loco.playbackTimeScale);
          } else {
            crossfadeTo('idle', 0.18);
          }
        }
      }
    }

    if (activeGlbRig) {
      activeGlbRig.update(dt);
      activeGlbRig.applyCombatOverlay(
        studioMode
          ? { style: null, progress: 0, isBlocking: activeClipName === 'defend', hurtIntensity: 0, leanX: 0, bankZ: 0 }
          : {
              style: activeCombatStyle ?? null,
              progress: combatProgress,
              classId: currentClassId,
              isBlocking,
              isStaggered,
              isBraking,
              isRecovering,
              isMounted: mounted,
              locomotionState: loco.locomotionState,
              hurtIntensity: Math.min(1, hurtFlash * 2.4),
              leanX: loco.forwardLeanRad,
              bankZ: loco.bankAngleRad,
            },
      );
    } else {
      mixer.update(dt);
    }

    // Cleave spin / dodge dive / turn banking in live gameplay
    if (!studioMode && (activeCombatStyle === 'aoe_spin' || (attackAnimTimer > 0 && skillAnimType === 'cleave'))) {
      const p = activeCombatStyle === 'aoe_spin' ? combatProgress : 1 - Math.min(1, attackAnimTimer / 0.38);
      bodyGroup.rotation.y = p * Math.PI * 2;
    } else {
      bodyGroup.rotation.y = THREE.MathUtils.damp(bodyGroup.rotation.y, 0, 14, dt);
    }

    if (!studioMode && activeCombatStyle === 'dodge_roll') {
      const dive = Math.sin(Math.max(0, Math.min(1, combatProgress)) * Math.PI);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, dive * 0.42, 16, dt);
    } else {
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0, 12, dt);
    }

    bodyGroup.rotation.z = studioMode
      ? 0
      : THREE.MathUtils.damp(bodyGroup.rotation.z, loco.bankAngleRad * 0.5, 10, dt);

    // Mount saddle positioning & quadruped gallop
    mountGroup.visible = mounted && !studioMode;
    if (mountGroup.visible) {
      gallopPhase += dt * (speedRatio > 0.05 ? 11.5 * speedRatio : 1.8);
      const gallop = speedRatio > 0.05 ? Math.sin(gallopPhase) * 0.6 * speedRatio : 0;
      horseLegs[0].rotation.x = gallop;
      horseLegs[1].rotation.x = gallop * 0.85;
      horseLegs[2].rotation.x = -gallop;
      horseLegs[3].rotation.x = -gallop * 0.85;
      mountGroup.position.y = speedRatio > 0.05 ? Math.abs(Math.sin(gallopPhase)) * 0.12 : 0;
      bodyGroup.position.y = 0.86 + mountGroup.position.y;
      shadowDisc.scale.set(1.42, 1.42, 1);
    } else {
      const crouchOffset = !studioMode && activeCombatStyle === 'dodge_roll'
        ? -0.22 * Math.sin(Math.max(0, Math.min(1, combatProgress)) * Math.PI)
        : 0;
      bodyGroup.position.y = crouchOffset;
      shadowDisc.scale.set(1, 1, 1);
    }

    // Give world hero commanding isometric readability while keeping exact 1:1 scale in Forge studio
    const desiredRigScale = studioMode ? 1.0 : 1.24;
    glbMountGroup.scale.setScalar(desiredRigScale);

    // Secondary cloth cape & sculpted wings animation
    const effectiveSpeed = studioMode
      ? activeClipName === 'run'
        ? 1.0
        : activeClipName === 'walk'
          ? 0.55
          : 0.08
      : speedRatio;
    capeRig.update(elapsed, effectiveSpeed);
    wingsRig.update(elapsed, effectiveSpeed);
    glbWingsRig.update(elapsed, effectiveSpeed);

    // Companions (Arcane Orb, Dark Spirit, Fairy Pet — gameplay only so Studio stays 100% pure realistic GLB)
    const showOrbs = !studioMode;
    if (arcaneOrbGroup.visible) {
      arcaneOrbGroup.visible = showOrbs && (CLASS_IDENTITIES[currentClassId]?.showArcaneOrb ?? false);
    }
    if (darkSpiritGroup.visible) {
      darkSpiritGroup.visible = showOrbs && (CLASS_IDENTITIES[currentClassId]?.showDarkSpirit ?? false);
    }
    if (arcaneOrbGroup.visible) {
      arcaneOrbGroup.position.set(
        -0.78 + Math.cos(elapsed * 2.2) * 0.12,
        1.56 + Math.sin(elapsed * 3.1) * 0.12 + (mountGroup.visible ? 0.8 : 0),
        0.22 + Math.sin(elapsed * 2.2) * 0.12,
      );
      arcaneOrbGroup.rotation.y = elapsed * 2.0;
      orbRing.rotation.z = elapsed * 2.6;
    }
    if (darkSpiritGroup.visible) {
      darkSpiritGroup.position.set(
        Math.cos(elapsed * 1.6 + 2.1) * 0.96,
        1.64 + Math.sin(elapsed * 2.9) * 0.14 + (mountGroup.visible ? 0.8 : 0),
        Math.sin(elapsed * 1.6 + 2.1) * 0.96,
      );
      darkSpiritGroup.rotation.y = -elapsed * 1.6;
    }
    if (petGroup.visible) {
      petGroup.position.set(
        Math.cos(elapsed * 2.0) * 1.05,
        1.92 + Math.sin(elapsed * 3.5) * 0.16 + (mountGroup.visible ? 0.8 : 0),
        Math.sin(elapsed * 2.0) * 1.05,
      );
      petGroup.rotation.y = -elapsed * 2.0;
      petWingL.rotation.y = Math.sin(elapsed * 16) * 0.4;
      petWingR.rotation.y = -Math.sin(elapsed * 16) * 0.4;
    }

    aegisBubble.visible = aegisActive && !studioMode;
    if (aegisBubble.visible) {
      aegisBubble.rotation.y += dt * 0.9;
    }

    if (hurtFlash > 0) {
      if (activeGlbRig) {
        activeGlbRig.setEmissiveFlash(0xdc2626, 0.55);
      } else {
        primaryMat.emissive.setHex(0xdc2626);
        primaryMat.emissiveIntensity = 0.72;
      }
    } else {
      if (activeGlbRig) {
        activeGlbRig.setEmissiveFlash(0x000000, 0);
      } else {
        primaryMat.emissive.setHex(basePrimaryEmissive);
        primaryMat.emissiveIntensity = basePrimaryEmissiveIntensity;
      }
    }
  };

  return {
    root,
    bodyGroup,
    skeleton,
    wingsGroup: glbWingsRig.root,
    mountGroup,
    petGroup,
    aegisBubble,
    armorMeshes,
    applyClassAppearance,
    applyCustomAppearance,
    applyEquipmentVisuals,
    playStudioPreviewClip,
    triggerCombatClip,
    clearCombatClip,
    getLocomotionState: () => currentLocomotionState,
    reloadClassGlb,
    setGlbStatusListener,
    dispose,
    updateAnimation,
  };
}
