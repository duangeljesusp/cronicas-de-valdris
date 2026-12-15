import * as THREE from 'three';
import { buildAnatomicalHumanoid } from '../characters/anatomicalHumanoid';
import { CharacterAppearance } from '../characters/characterAppearance';
import { getClothBumpMap, getHammeredMetalMaps, getLeatherBumpMap } from '../characters/characterMaterials';
import { NpcDefinition, NpcRole } from './npcDefinitions';

export interface NpcMeshRig {
  id: string;
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  beaconGem: THREE.Mesh;
  update: (elapsed: number) => void;
}

const NPC_APPEARANCE_BY_ROLE: Record<NpcRole, CharacterAppearance> = {
  blacksmith: {
    genderBuild: 'robust_male',
    ageLook: 'seasoned',
    skinTone: 'warm',
    hairStyle: 'short_swept',
    hairColor: 'auburn',
    eyeColorHex: 0x784421,
    beardStyle: 'full_warrior',
    scarStyle: 'cheek_scar',
    showHelm: false,
    showCape: false,
    wingStyle: 'none',
    pointedEars: false,
  },
  merchant: {
    genderBuild: 'athletic_female',
    ageLook: 'young',
    skinTone: 'olive',
    hairStyle: 'braid',
    hairColor: 'chestnut',
    eyeColorHex: 0x10b981,
    beardStyle: 'none',
    scarStyle: 'none',
    showHelm: false,
    showCape: false,
    wingStyle: 'none',
    pointedEars: false,
  },
  alchemist: {
    genderBuild: 'slender_female',
    ageLook: 'young',
    skinTone: 'ivory',
    hairStyle: 'long_flowing',
    hairColor: 'raven_blue',
    eyeColorHex: 0x38bdf8,
    beardStyle: 'none',
    scarStyle: 'arcane_rune',
    showHelm: false,
    showCape: false,
    wingStyle: 'none',
    pointedEars: true,
  },
  quest_master: {
    genderBuild: 'athletic_male',
    ageLook: 'seasoned',
    skinTone: 'fair',
    hairStyle: 'short_swept',
    hairColor: 'silver',
    eyeColorHex: 0x3b82f6,
    beardStyle: 'trimmed',
    scarStyle: 'brow_slash',
    showHelm: false,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  warehouse: {
    genderBuild: 'robust_male',
    ageLook: 'elder',
    skinTone: 'bronze',
    hairStyle: 'wizard_long',
    hairColor: 'silver',
    eyeColorHex: 0xf59e0b,
    beardStyle: 'wizard_long',
    scarStyle: 'none',
    showHelm: false,
    showCape: false,
    wingStyle: 'none',
    pointedEars: false,
  },
  instructor: {
    genderBuild: 'athletic_male',
    ageLook: 'young',
    skinTone: 'warm',
    hairStyle: 'spiky_warrior',
    hairColor: 'obsidian',
    eyeColorHex: 0xf43f5e,
    beardStyle: 'stubble',
    scarStyle: 'brow_slash',
    showHelm: false,
    showCape: false,
    wingStyle: 'none',
    pointedEars: false,
  },
  priest_master: {
    genderBuild: 'athletic_female',
    ageLook: 'young',
    skinTone: 'fair',
    hairStyle: 'long_flowing',
    hairColor: 'golden',
    eyeColorHex: 0xfbbf24,
    beardStyle: 'none',
    scarStyle: 'none',
    showHelm: false,
    showCape: false,
    wingStyle: 'none',
    pointedEars: false,
  },
};

function makeLathe(pts: [number, number][], segs = 14, sx = 1, sz = 1): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y)),
    segs,
  );
  if (sx !== 1 || sz !== 1) geo.scale(sx, 1, sz);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an individualized anatomical human NPC using ValdrisHumanoidRig_v2 with real faces,
 * hair, beards, distinct body builds, custom role attire, and handheld props.
 */
export function buildNpcRig(def: NpcDefinition, contactShadowTex: THREE.Texture): NpcMeshRig {
  const root = new THREE.Group();
  root.position.set(def.position.x, 0, def.position.z);
  root.rotation.y = def.facingAngle;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 18),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const appearance = NPC_APPEARANCE_BY_ROLE[def.role] ?? NPC_APPEARANCE_BY_ROLE.merchant;
  const humanoid = buildAnatomicalHumanoid(appearance);
  root.add(humanoid.root);

  const metalMaps = getHammeredMetalMaps();
  const clothBump = getClothBumpMap();
  const leatherBump = getLeatherBumpMap();

  const garmentMat = new THREE.MeshStandardMaterial({
    color: def.robeColor,
    roughness: def.role === 'quest_master' || def.role === 'instructor' ? 0.3 : 0.8,
    metalness: def.role === 'quest_master' || def.role === 'instructor' ? 0.72 : 0.08,
    bumpMap: def.role === 'quest_master' ? metalMaps.bumpMap : clothBump,
    bumpScale: 0.02,
    side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.24,
    metalness: 0.84,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.015,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2214,
    roughness: 0.84,
    bumpMap: leatherBump,
    bumpScale: 0.02,
  });

  humanoid.undersuitMat.color.setHex(def.role === 'blacksmith' ? 0x2a1d17 : def.robeColor);

  // Role-distinct torso clothing / armor / leather apron
  const bodice = new THREE.Mesh(
    makeLathe([[0.178, -0.02], [0.228, 0.14], [0.252, 0.29], [0.23, 0.39], [0.14, 0.44]], 16, 1.16, 0.82),
    def.role === 'blacksmith' ? leatherMat : garmentMat,
  );
  bodice.castShadow = true;
  humanoid.chestArmorSlot.add(bodice);

  // Waist belt + skirt/apron depending on role
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 8, 18), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.16, 0.84, 1);
  belt.position.y = 0.08;
  humanoid.waistSlot.add(belt);

  if (def.role === 'alchemist' || def.role === 'priest_master' || def.role === 'merchant' || def.role === 'warehouse') {
    const skirt = new THREE.Mesh(
      makeLathe([[0.36, -0.76], [0.3, -0.42], [0.23, -0.14], [0.195, 0.08]], 18, 1.1, 0.88),
      garmentMat,
    );
    skirt.castShadow = true;
    humanoid.waistSlot.add(skirt);
  } else if (def.role === 'blacksmith') {
    // Heavy leather smithing apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.04), leatherMat);
    apron.position.set(0, -0.26, 0.175);
    humanoid.waistSlot.add(apron);
  }

  // Distinct Role Shoulder / Head / Handheld Props
  if (def.role === 'blacksmith') {
    const hammer = new THREE.Group();
    hammer.rotation.x = Math.PI * 0.42;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.85, 8), leatherMat);
    shaft.position.y = 0.28;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.15), accentMat);
    head.position.y = 0.7;
    hammer.add(shaft, head);
    humanoid.rightHandWeaponSlot.add(hammer);
  } else if (def.role === 'alchemist') {
    const flask = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.4, roughness: 0.12 }),
    );
    flask.position.set(0, -0.02, 0.08);
    humanoid.leftHandWeaponSlot.add(flask);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.7, 8), leatherMat);
    staff.position.y = 0.56;
    humanoid.rightHandWeaponSlot.add(staff);
  } else if (def.role === 'quest_master' || def.role === 'instructor') {
    for (const s of [-1, 1]) {
      const pd = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), accentMat);
      pd.position.set(s * 0.02, 0.03, 0);
      if (s === -1) humanoid.leftShoulderSlot.add(pd);
      else humanoid.rightShoulderSlot.add(pd);
    }
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 2.05, 8), accentMat);
    spear.position.y = 0.72;
    humanoid.rightHandWeaponSlot.add(spear);
  } else if (def.role === 'priest_master') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.016, 8, 22), accentMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.26, -0.03);
    humanoid.headgearSlot.add(halo);
    const scepter = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.55, 8), accentMat);
    scepter.position.y = 0.52;
    humanoid.rightHandWeaponSlot.add(scepter);
  } else if (def.role === 'merchant') {
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.14), leatherMat);
    satchel.position.set(-0.22, -0.08, 0.06);
    humanoid.waistSlot.add(satchel);
  }

  // Subtle floating role diamond beacon above NPC head
  const beaconGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({
      color: def.accentColor,
      emissive: def.accentColor,
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.4,
    }),
  );
  beaconGem.position.y = 2.48;
  root.add(beaconGem);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.88, 24),
    new THREE.MeshBasicMaterial({
      color: def.accentColor,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.03;
  root.add(baseRing);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.0, 2.5, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.position.y = 1.25;
  hitProxy.userData = { entityKind: 'npc', npcId: def.id };
  root.add(hitProxy);

  // Relaxed standing arm pose
  humanoid.leftUpperArm.rotation.z = -0.14;
  humanoid.rightUpperArm.rotation.z = 0.14;
  humanoid.rightForearm.rotation.x = -0.35;

  return {
    id: def.id,
    root,
    hitProxy,
    beaconGem,
    update: (elapsed: number) => {
      beaconGem.rotation.y = elapsed * 1.7;
      beaconGem.position.y = 2.48 + Math.sin(elapsed * 2.4) * 0.1;
      humanoid.spine.rotation.x = Math.sin(elapsed * 1.8 + def.position.x) * 0.025;
      humanoid.head.rotation.y = Math.sin(elapsed * 0.9 + def.position.z) * 0.14;
    },
  };
}
