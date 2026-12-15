import { CharacterClassId } from '../classes/classDefinitions';
import { MonsterTypeId } from '../monsters/monsterDefinitions';

export interface ModelAssetRecord {
  id: string;
  category: 'hero_class' | 'monster' | 'animation_pack' | 'wings';
  displayName: string;
  sourceType: 'real_glb_rigged' | 'articulated_creature_rig' | 'mixamo_mocap_json';
  glbPath?: string;
  available: boolean;
  targetHeightMeters?: number;
  skeletonStandard:
    | 'Mixamo_65Bone_Humanoid'
    | 'ValdrisQuadrupedRig_v2'
    | 'ValdrisArachnidRig_v2'
    | 'ValdrisDragonRig_v2';
  animations: string[];
  sourceAssetName: string;
  license: string;
  status: 'glb_production' | 'awaiting_external_glb';
}

export const MIXAMO_ANIMATION_BUNDLE_URL = '/models/animations/valdris_mixamo_clips.json';

export const HERO_GLB_MANIFEST: Record<
  CharacterClassId,
  { glbPath: string; sourceAssetName: string; targetHeight: number; hasBuiltInWeapon: boolean }
> = {
  knight: {
    glbPath: '/models/heroes/knight.glb',
    sourceAssetName: 'Mixamo Paladin WProp J Nordstrom (Plate Armor + Sword & Shield)',
    targetHeight: 1.92,
    hasBuiltInWeapon: true,
  },
  paladin: {
    glbPath: '/models/heroes/paladin.glb',
    sourceAssetName: 'Mixamo Knight D Pelegrini (Armored Crusader + Face)',
    targetHeight: 1.88,
    hasBuiltInWeapon: false,
  },
  mage: {
    glbPath: '/models/heroes/mage.glb',
    sourceAssetName: 'Mixamo Ganfaul M Aure (Dark Fantasy Archmage)',
    targetHeight: 1.84,
    hasBuiltInWeapon: false,
  },
  elf: {
    glbPath: '/models/heroes/elf.glb',
    sourceAssetName: 'Mixamo Erika Archer With BowArrow (Armored Archer + Bow)',
    targetHeight: 1.76,
    hasBuiltInWeapon: true,
  },
  assassin: {
    glbPath: '/models/heroes/assassin.glb',
    sourceAssetName: 'Mixamo Arissa (Shadow Assassin + Cloaked Blades)',
    targetHeight: 1.78,
    hasBuiltInWeapon: true,
  },
  priest: {
    glbPath: '/models/heroes/priest.glb',
    sourceAssetName: 'Mixamo Medea By M Arrebola (Robed Cleric / Priestess)',
    targetHeight: 1.75,
    hasBuiltInWeapon: false,
  },
  summoner: {
    glbPath: '/models/heroes/summoner.glb',
    sourceAssetName: 'Mixamo Vampire A Lusth (Abyssal Summoner)',
    targetHeight: 1.82,
    hasBuiltInWeapon: false,
  },
  magic_gladiator: {
    glbPath: '/models/heroes/magic_gladiator.glb',
    sourceAssetName: 'Mixamo Maria WProp J J Ong (Armored Greatsword Warrior)',
    targetHeight: 1.82,
    hasBuiltInWeapon: true,
  },
  shadow_ranger: {
    glbPath: '/models/heroes/shadow_ranger.glb',
    sourceAssetName: 'Mixamo Akai E Espiritu (Shadow Stalker)',
    targetHeight: 1.78,
    hasBuiltInWeapon: false,
  },
  necromancer_knight: {
    glbPath: '/models/heroes/necromancer_knight.glb',
    sourceAssetName: 'Mixamo Nightshade J Friedrich (Abyssal Death Knight)',
    targetHeight: 1.92,
    hasBuiltInWeapon: false,
  },
};

export const MONSTER_GLB_MANIFEST: Partial<
  Record<MonsterTypeId, { glbPath: string; sourceAssetName: string; targetHeight: number }>
> = {
  goblin: {
    glbPath: '/models/monsters/goblin.glb',
    sourceAssetName: 'Mixamo Goblin D Shareyko (Sculpted Goblin)',
    targetHeight: 1.32,
  },
  orc: {
    glbPath: '/models/monsters/orc.glb',
    sourceAssetName: 'Mixamo Warrok W Kurniawan (Armored Orc Brute)',
    targetHeight: 2.28,
  },
  skeleton: {
    glbPath: '/models/monsters/skeleton.glb',
    sourceAssetName: 'Mixamo Skeletonzombie T Avelange (Undead Warrior)',
    targetHeight: 1.88,
  },
  golem: {
    glbPath: '/models/monsters/golem.glb',
    sourceAssetName: 'Mixamo Maw J Laygo (Monolithic Stone Beast)',
    targetHeight: 2.65,
  },
  demon: {
    glbPath: '/models/monsters/abyssal_lord.glb',
    sourceAssetName: 'Mixamo Demon T Wiezzorek (Abyssal Demon Conjurer)',
    targetHeight: 2.38,
  },
  catacomb_lord: {
    glbPath: '/models/heroes/necromancer_knight.glb',
    sourceAssetName: 'Mixamo Nightshade J Friedrich (Sovereign of the Catacombs Boss)',
    targetHeight: 2.85,
  },
  abyssal_lord: {
    glbPath: '/models/monsters/abyssal_lord.glb',
    sourceAssetName: 'Mixamo Demon T Wiezzorek (Horned Abyssal Demon Boss)',
    targetHeight: 3.15,
  },
};

const HERO_ANIMATIONS = [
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

/**
 * Authoritative registry of all 3D character, monster, and animation assets in Crónicas de Valdris.
 * Honestly distinguishes real rigged GLB assets from articulated non-humanoid rigs awaiting external GLBs.
 */
export const ASSET_MANIFEST: ModelAssetRecord[] = [
  {
    id: 'anim_mixamo_sword_shield_bundle',
    category: 'animation_pack',
    displayName: 'Pack Motion-Capture Mixamo (10 clips)',
    sourceType: 'mixamo_mocap_json',
    glbPath: MIXAMO_ANIMATION_BUNDLE_URL,
    available: true,
    skeletonStandard: 'Mixamo_65Bone_Humanoid',
    animations: HERO_ANIMATIONS,
    sourceAssetName: 'Adobe Mixamo Sword & Shield / Victory Motion Capture Pack',
    license: 'Adobe Mixamo Royalty-Free Commercial Game License',
    status: 'glb_production',
  },
  ...(Object.entries(HERO_GLB_MANIFEST) as [
    CharacterClassId,
    (typeof HERO_GLB_MANIFEST)[CharacterClassId],
  ][]).map(([clsId, info]) => ({
    id: `hero_${clsId}`,
    category: 'hero_class' as const,
    displayName: `Héroe: ${clsId}`,
    sourceType: 'real_glb_rigged' as const,
    glbPath: info.glbPath,
    available: true,
    targetHeightMeters: info.targetHeight,
    skeletonStandard: 'Mixamo_65Bone_Humanoid' as const,
    animations: HERO_ANIMATIONS,
    sourceAssetName: info.sourceAssetName,
    license: 'Adobe Mixamo Royalty-Free Commercial Game License (Optimized PBR GLB)',
    status: 'glb_production' as const,
  })),
  ...(Object.entries(MONSTER_GLB_MANIFEST) as [
    MonsterTypeId,
    NonNullable<(typeof MONSTER_GLB_MANIFEST)[MonsterTypeId]>,
  ][]).map(([mobId, info]) => ({
    id: `monster_${mobId}`,
    category: 'monster' as const,
    displayName: `Criatura: ${mobId}`,
    sourceType: 'real_glb_rigged' as const,
    glbPath: info.glbPath,
    available: true,
    targetHeightMeters: info.targetHeight,
    skeletonStandard: 'Mixamo_65Bone_Humanoid' as const,
    animations: ['idle', 'walk', 'run', 'attack', 'hit', 'die'],
    sourceAssetName: info.sourceAssetName,
    license: 'Adobe Mixamo Royalty-Free Commercial Game License (Optimized PBR GLB)',
    status: 'glb_production' as const,
  })),
  {
    id: 'monster_wolf',
    category: 'monster',
    displayName: 'Lobo Salvaje Sombrío (Cuadrúpedo)',
    sourceType: 'articulated_creature_rig',
    available: false,
    skeletonStandard: 'ValdrisQuadrupedRig_v2',
    animations: ['idle', 'patrol', 'gallop_chase', 'telegraph', 'bite_lunge', 'dying'],
    sourceAssetName: 'Articulated Quadruped Fallback (Drop /models/monsters/wolf.glb to override)',
    license: 'Original Procedural Fallback — External Realistic Quadruped GLB Pending',
    status: 'awaiting_external_glb',
  },
  {
    id: 'monster_spider',
    category: 'monster',
    displayName: 'Araña Gigante de las Ruinas (Arácnido)',
    sourceType: 'articulated_creature_rig',
    available: false,
    skeletonStandard: 'ValdrisArachnidRig_v2',
    animations: ['idle', 'scurry', 'telegraph', 'venom_bite', 'dying'],
    sourceAssetName: 'Articulated 8-Leg Arachnid Fallback (Drop /models/monsters/spider.glb to override)',
    license: 'Original Procedural Fallback — External Realistic Arachnid GLB Pending',
    status: 'awaiting_external_glb',
  },
  {
    id: 'monster_dragon',
    category: 'monster',
    displayName: 'Dragón Ceniza Vaelgor (Bestia Alada)',
    sourceType: 'articulated_creature_rig',
    available: false,
    skeletonStandard: 'ValdrisDragonRig_v2',
    animations: ['idle_hover', 'wing_flight', 'tail_sweep', 'telegraph_breath', 'attack', 'dying'],
    sourceAssetName: 'Articulated Winged Dragon Fallback (Drop /models/monsters/dragon.glb to override)',
    license: 'Original Procedural Fallback — External Realistic Dragon GLB Pending',
    status: 'awaiting_external_glb',
  },
];
