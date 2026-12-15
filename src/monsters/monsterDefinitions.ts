import { EnemyAiState, EnemyDifficultyTier } from '../ai/enemyBrain';
import { RegionId } from '../maps/mapDefinitions';

export type MonsterTypeId =
  | 'goblin'
  | 'wolf'
  | 'spider'
  | 'skeleton'
  | 'orc'
  | 'golem'
  | 'demon'
  | 'catacomb_lord'
  | 'dragon'
  | 'abyssal_lord';

export type MonsterBehaviorPolicy =
  | 'skirmisher_flank'
  | 'dash_charger'
  | 'shielded_bruiser'
  | 'heavy_cleaver'
  | 'stone_juggernaut'
  | 'abyssal_caster'
  | 'catacomb_boss'
  | 'dragon_aerial'
  | 'abyssal_boss';

export interface LootDropRule {
  itemId: string;
  chance: number; // 0..1
  minQty: number;
  maxQty: number;
}

export interface MonsterArchetype {
  id: MonsterTypeId;
  name: string;
  title?: string;
  isBoss?: boolean;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  moveSpeed: number;
  aggroRadius: number;
  leashRadius: number;
  attackRange: number;
  attackCooldown: number;
  telegraphDuration: number;
  expReward: number;
  goldMin: number;
  goldMax: number;
  respawnSeconds: number;
  behavior: MonsterBehaviorPolicy;
  primaryColor: number;
  accentColor: number;
  scale: number;
  lootTable: LootDropRule[];
}

export interface MonsterSpawnPoint {
  id: string;
  type: MonsterTypeId;
  regionId: RegionId;
  tier?: EnemyDifficultyTier;
  packId?: string;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
}

export interface MonsterRuntimeState {
  id: string;
  type: MonsterTypeId;
  regionId: RegionId;
  tier: EnemyDifficultyTier;
  name: string;
  title?: string;
  isBoss?: boolean;
  level: number;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  facingAngle: number;
  alive: boolean;
  aiState: EnemyAiState;
  aiIntentLabel?: string;
  bossPhase?: 1 | 2 | 3;
  personalityTrait?: string;
  isEnraged?: boolean;
  isGuarding?: boolean;
}

export const MONSTER_ARCHETYPES: Record<MonsterTypeId, MonsterArchetype> = {
  goblin: {
    id: 'goblin',
    name: 'Goblin Saqueador',
    level: 1,
    maxHp: 95,
    attack: 12,
    defense: 4,
    moveSpeed: 3.9,
    aggroRadius: 9.5,
    leashRadius: 18.0,
    attackRange: 2.3,
    attackCooldown: 1.55,
    telegraphDuration: 0.35,
    expReward: 38,
    goldMin: 16,
    goldMax: 28,
    respawnSeconds: 15,
    behavior: 'skirmisher_flank',
    primaryColor: 0x4d7c3f,
    accentColor: 0x92400e,
    scale: 0.94,
    lootTable: [
      { itemId: 'goblin_fang', chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: 'hp_potion_small', chance: 0.35, minQty: 1, maxQty: 1 },
      { itemId: 'forge_crystal', chance: 0.14, minQty: 1, maxQty: 1 },
    ],
  },
  wolf: {
    id: 'wolf',
    name: 'Lobo Salvaje Sombrío',
    level: 2,
    maxHp: 130,
    attack: 17,
    defense: 6,
    moveSpeed: 4.8,
    aggroRadius: 11.0,
    leashRadius: 21.0,
    attackRange: 2.6,
    attackCooldown: 1.35,
    telegraphDuration: 0.48,
    expReward: 56,
    goldMin: 24,
    goldMax: 40,
    respawnSeconds: 17,
    behavior: 'dash_charger',
    primaryColor: 0x334155,
    accentColor: 0x38bdf8,
    scale: 1.05,
    lootTable: [
      { itemId: 'hp_potion_small', chance: 0.4, minQty: 1, maxQty: 1 },
      { itemId: 'mp_potion_small', chance: 0.35, minQty: 1, maxQty: 1 },
      { itemId: 'forge_crystal', chance: 0.22, minQty: 1, maxQty: 1 },
    ],
  },
  spider: {
    id: 'spider',
    name: 'Araña Gigante de las Ruinas',
    level: 3,
    maxHp: 150,
    attack: 19,
    defense: 7,
    moveSpeed: 4.3,
    aggroRadius: 10.5,
    leashRadius: 18.5,
    attackRange: 2.5,
    attackCooldown: 1.45,
    telegraphDuration: 0.44,
    expReward: 68,
    goldMin: 28,
    goldMax: 48,
    respawnSeconds: 18,
    behavior: 'skirmisher_flank',
    primaryColor: 0x1e1b2e,
    accentColor: 0x22c55e,
    scale: 1.08,
    lootTable: [
      { itemId: 'hp_potion_small', chance: 0.42, minQty: 1, maxQty: 1 },
      { itemId: 'mp_potion_small', chance: 0.36, minQty: 1, maxQty: 1 },
      { itemId: 'forge_crystal', chance: 0.26, minQty: 1, maxQty: 1 },
    ],
  },
  skeleton: {
    id: 'skeleton',
    name: 'Esqueleto Guerrero',
    level: 4,
    maxHp: 195,
    attack: 23,
    defense: 12,
    moveSpeed: 3.15,
    aggroRadius: 10.2,
    leashRadius: 18.0,
    attackRange: 2.8,
    attackCooldown: 1.8,
    telegraphDuration: 0.58,
    expReward: 88,
    goldMin: 38,
    goldMax: 66,
    respawnSeconds: 20,
    behavior: 'shielded_bruiser',
    primaryColor: 0xd6d3d1,
    accentColor: 0x7c3aed,
    scale: 1.1,
    lootTable: [
      { itemId: 'bone_shard', chance: 0.75, minQty: 1, maxQty: 2 },
      { itemId: 'forge_crystal', chance: 0.32, minQty: 1, maxQty: 1 },
      { itemId: 'hp_potion_major', chance: 0.28, minQty: 1, maxQty: 1 },
      { itemId: 'runic_claymore', chance: 0.08, minQty: 1, maxQty: 1 },
    ],
  },
  orc: {
    id: 'orc',
    name: 'Orco Rompehuesos',
    level: 5,
    maxHp: 265,
    attack: 29,
    defense: 13,
    moveSpeed: 3.35,
    aggroRadius: 11.0,
    leashRadius: 20.0,
    attackRange: 3.0,
    attackCooldown: 1.9,
    telegraphDuration: 0.62,
    expReward: 118,
    goldMin: 52,
    goldMax: 88,
    respawnSeconds: 22,
    behavior: 'heavy_cleaver',
    primaryColor: 0x4b6b38,
    accentColor: 0x991b1b,
    scale: 1.24,
    lootTable: [
      { itemId: 'forge_crystal', chance: 0.4, minQty: 1, maxQty: 2 },
      { itemId: 'iron_ore_vein', chance: 0.45, minQty: 1, maxQty: 1 },
      { itemId: 'hp_potion_major', chance: 0.36, minQty: 1, maxQty: 1 },
      { itemId: 'warlord_gauntlets', chance: 0.14, minQty: 1, maxQty: 1 },
    ],
  },
  golem: {
    id: 'golem',
    name: 'Golem Rúnico de Basalto',
    level: 6,
    maxHp: 370,
    attack: 34,
    defense: 20,
    moveSpeed: 2.4,
    aggroRadius: 10.5,
    leashRadius: 18.0,
    attackRange: 3.35,
    attackCooldown: 2.3,
    telegraphDuration: 0.78,
    expReward: 160,
    goldMin: 78,
    goldMax: 126,
    respawnSeconds: 28,
    behavior: 'stone_juggernaut',
    primaryColor: 0x475569,
    accentColor: 0x38bdf8,
    scale: 1.38,
    lootTable: [
      { itemId: 'forge_crystal', chance: 0.68, minQty: 1, maxQty: 2 },
      { itemId: 'iron_ore_vein', chance: 0.55, minQty: 1, maxQty: 2 },
      { itemId: 'aether_plate', chance: 0.16, minQty: 1, maxQty: 1 },
      { itemId: 'hp_potion_major', chance: 0.45, minQty: 1, maxQty: 2 },
    ],
  },
  demon: {
    id: 'demon',
    name: 'Demonio del Abismo',
    level: 8,
    maxHp: 390,
    attack: 38,
    defense: 17,
    moveSpeed: 3.65,
    aggroRadius: 12.2,
    leashRadius: 22.0,
    attackRange: 3.1,
    attackCooldown: 1.85,
    telegraphDuration: 0.58,
    expReward: 210,
    goldMin: 110,
    goldMax: 165,
    respawnSeconds: 26,
    behavior: 'abyssal_caster',
    primaryColor: 0x3b1824,
    accentColor: 0xef4444,
    scale: 1.18,
    lootTable: [
      { itemId: 'abyssal_shard', chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: 'forge_crystal', chance: 0.52, minQty: 1, maxQty: 2 },
      { itemId: 'hp_potion_major', chance: 0.48, minQty: 1, maxQty: 2 },
    ],
  },
  catacomb_lord: {
    id: 'catacomb_lord',
    name: 'Señor de las Catacumbas',
    title: 'Soberano de las Criptas · Jefe de 3 Fases',
    isBoss: true,
    level: 8,
    maxHp: 740,
    attack: 42,
    defense: 21,
    moveSpeed: 3.35,
    aggroRadius: 14.0,
    leashRadius: 24.0,
    attackRange: 3.9,
    attackCooldown: 1.95,
    telegraphDuration: 0.76,
    expReward: 420,
    goldMin: 260,
    goldMax: 390,
    respawnSeconds: 55,
    behavior: 'catacomb_boss',
    primaryColor: 0x241736,
    accentColor: 0xa855f7,
    scale: 1.44,
    lootTable: [
      { itemId: 'bone_shard', chance: 1.0, minQty: 3, maxQty: 5 },
      { itemId: 'forge_crystal', chance: 1.0, minQty: 2, maxQty: 4 },
      { itemId: 'runic_claymore', chance: 0.48, minQty: 1, maxQty: 1 },
      { itemId: 'aether_plate', chance: 0.36, minQty: 1, maxQty: 1 },
    ],
  },
  dragon: {
    id: 'dragon',
    name: 'Dragón Ceniza Vaelgor',
    title: 'Guardián Alado de las Cumbres · Jefe Mundial',
    isBoss: true,
    level: 9,
    maxHp: 820,
    attack: 46,
    defense: 22,
    moveSpeed: 3.8,
    aggroRadius: 14.5,
    leashRadius: 25.0,
    attackRange: 4.5,
    attackCooldown: 2.05,
    telegraphDuration: 0.82,
    expReward: 490,
    goldMin: 310,
    goldMax: 460,
    respawnSeconds: 65,
    behavior: 'dragon_aerial',
    primaryColor: 0x7f1d1d,
    accentColor: 0xf97316,
    scale: 1.45,
    lootTable: [
      { itemId: 'forge_crystal', chance: 1.0, minQty: 3, maxQty: 5 },
      { itemId: 'sovereign_blade', chance: 0.5, minQty: 1, maxQty: 1 },
      { itemId: 'aether_wings', chance: 0.4, minQty: 1, maxQty: 1 },
    ],
  },
  abyssal_lord: {
    id: 'abyssal_lord',
    name: 'Señor Abisal Malakor',
    title: 'Tirano del Abismo · Jefe Mundial',
    isBoss: true,
    level: 10,
    maxHp: 960,
    attack: 50,
    defense: 24,
    moveSpeed: 3.45,
    aggroRadius: 15.0,
    leashRadius: 25.0,
    attackRange: 4.1,
    attackCooldown: 1.95,
    telegraphDuration: 0.78,
    expReward: 620,
    goldMin: 380,
    goldMax: 560,
    respawnSeconds: 70,
    behavior: 'abyssal_boss',
    primaryColor: 0x1e1b2e,
    accentColor: 0xdc2626,
    scale: 1.5,
    lootTable: [
      { itemId: 'abyssal_shard', chance: 1.0, minQty: 3, maxQty: 5 },
      { itemId: 'forge_crystal', chance: 1.0, minQty: 3, maxQty: 4 },
      { itemId: 'sovereign_blade', chance: 0.52, minQty: 1, maxQty: 1 },
      { itemId: 'aether_fairy_pet', chance: 0.42, minQty: 1, maxQty: 1 },
    ],
  },
};

export const INITIAL_MONSTER_SPAWNS: MonsterSpawnPoint[] = [
  // === REGIÓN 2: BOSQUE DE LOS SUSURROS (Nv. 1–4) ===
  // Banda Goblin (flanquean en grupo, huyen si quedan solos y heridos)
  { id: 'mob_goblin_1', type: 'goblin', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_goblins', homeX: -14, homeZ: 38, patrolRadius: 4.5 },
  { id: 'mob_goblin_2', type: 'goblin', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_goblins', homeX: -19, homeZ: 46, patrolRadius: 4.5 },
  { id: 'mob_goblin_3', type: 'goblin', regionId: 'whispering_forest', tier: 'elite', packId: 'pack_forest_goblins', homeX: -11, homeZ: 48, patrolRadius: 4.5 },
  // Manada de Lobos (rodean y embisten coordinados)
  { id: 'mob_wolf_1', type: 'wolf', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_wolves', homeX: 14, homeZ: 42, patrolRadius: 6.0 },
  { id: 'mob_wolf_2', type: 'wolf', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_wolves', homeX: 21, homeZ: 47, patrolRadius: 6.0 },
  { id: 'mob_wolf_alpha', type: 'wolf', regionId: 'whispering_forest', tier: 'champion', packId: 'pack_forest_wolves', homeX: 16, homeZ: 53, patrolRadius: 5.5 },
  // Arañas Gigantes en las ruinas del sur del río
  { id: 'mob_spider_1', type: 'spider', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_spiders', homeX: -14, homeZ: 74, patrolRadius: 4.5 },
  { id: 'mob_spider_2', type: 'spider', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_spiders', homeX: -22, homeZ: 82, patrolRadius: 4.5 },
  { id: 'mob_spider_elite', type: 'spider', regionId: 'whispering_forest', tier: 'elite', packId: 'pack_forest_spiders', homeX: -11, homeZ: 88, patrolRadius: 4.5 },
  // Esqueletos exploradores cerca del claro antiguo
  { id: 'mob_skeleton_1', type: 'skeleton', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_skeletons', homeX: 14, homeZ: 76, patrolRadius: 5.0 },
  { id: 'mob_skeleton_2', type: 'skeleton', regionId: 'whispering_forest', tier: 'normal', packId: 'pack_forest_skeletons', homeX: 20, homeZ: 82, patrolRadius: 5.0 },

  // === REGIÓN 3: MONTAÑAS DE HIERRO (Nv. 4–7) ===
  // Horda Orca (cargas, aturdimiento y furia bajo 40% HP)
  { id: 'mob_orc_1', type: 'orc', regionId: 'iron_mountains', tier: 'normal', packId: 'pack_mtn_orcs', homeX: 66, homeZ: 24, patrolRadius: 5.0 },
  { id: 'mob_orc_2', type: 'orc', regionId: 'iron_mountains', tier: 'normal', packId: 'pack_mtn_orcs', homeX: 72, homeZ: 32, patrolRadius: 5.0 },
  { id: 'mob_orc_elite', type: 'orc', regionId: 'iron_mountains', tier: 'elite', packId: 'pack_mtn_orcs', homeX: 66, homeZ: 39, patrolRadius: 4.8 },
  { id: 'mob_orc_champ', type: 'orc', regionId: 'iron_mountains', tier: 'champion', packId: 'pack_mtn_orcs', homeX: 83, homeZ: 42, patrolRadius: 4.5 },
  // Lobos de la tundra montañosa
  { id: 'mob_mtn_wolf_1', type: 'wolf', regionId: 'iron_mountains', tier: 'normal', packId: 'pack_mtn_wolves', homeX: 78, homeZ: -6, patrolRadius: 6.0 },
  { id: 'mob_mtn_wolf_2', type: 'wolf', regionId: 'iron_mountains', tier: 'elite', packId: 'pack_mtn_wolves', homeX: 86, homeZ: -2, patrolRadius: 6.0 },
  // Golems Rúnicos de la Meseta
  { id: 'mob_golem_1', type: 'golem', regionId: 'iron_mountains', tier: 'normal', packId: 'pack_mtn_golems', homeX: 105, homeZ: 42, patrolRadius: 4.0 },
  { id: 'mob_golem_elite', type: 'golem', regionId: 'iron_mountains', tier: 'elite', packId: 'pack_mtn_golems', homeX: 109, homeZ: 56, patrolRadius: 4.0 },
  // Jefe Mundial: Dragón Ceniza Vaelgor
  { id: 'boss_dragon', type: 'dragon', regionId: 'iron_mountains', tier: 'world_boss', homeX: 120, homeZ: 16, patrolRadius: 5.0 },

  // === REGIÓN 4: DESIERTO DE LAS CENIZAS (Nv. 4–7) ===
  { id: 'mob_des_goblin', type: 'goblin', regionId: 'ashen_desert', tier: 'elite', packId: 'pack_desert_raiders', homeX: -64, homeZ: 16, patrolRadius: 5.0 },
  { id: 'mob_des_orc', type: 'orc', regionId: 'ashen_desert', tier: 'elite', packId: 'pack_desert_raiders', homeX: -68, homeZ: 23, patrolRadius: 5.0 },
  { id: 'mob_des_spider_1', type: 'spider', regionId: 'ashen_desert', tier: 'normal', packId: 'pack_desert_spiders', homeX: -88, homeZ: 36, patrolRadius: 5.0 },
  { id: 'mob_des_spider_2', type: 'spider', regionId: 'ashen_desert', tier: 'elite', packId: 'pack_desert_spiders', homeX: -96, homeZ: 42, patrolRadius: 5.0 },
  { id: 'mob_des_skel_1', type: 'skeleton', regionId: 'ashen_desert', tier: 'normal', packId: 'pack_desert_temple', homeX: -106, homeZ: 44, patrolRadius: 4.5 },
  { id: 'mob_des_skel_2', type: 'skeleton', regionId: 'ashen_desert', tier: 'elite', packId: 'pack_desert_temple', homeX: -104, homeZ: 56, patrolRadius: 4.5 },
  { id: 'mob_des_golem', type: 'golem', regionId: 'ashen_desert', tier: 'elite', homeX: -90, homeZ: 60, patrolRadius: 3.8 },

  // === REGIÓN 5: CATACUMBAS OLVIDADAS (Nv. 6–9) ===
  // Falange Esquelética en pasillos abovedados
  { id: 'mob_cata_skel_1', type: 'skeleton', regionId: 'forgotten_catacombs', tier: 'normal', packId: 'pack_cata_phalanx', homeX: -72, homeZ: 132, patrolRadius: 4.2 },
  { id: 'mob_cata_skel_2', type: 'skeleton', regionId: 'forgotten_catacombs', tier: 'normal', packId: 'pack_cata_phalanx', homeX: -67, homeZ: 143, patrolRadius: 4.2 },
  { id: 'mob_cata_skel_3', type: 'skeleton', regionId: 'forgotten_catacombs', tier: 'elite', packId: 'pack_cata_phalanx', homeX: -77, homeZ: 143, patrolRadius: 4.2 },
  // Demonios Custodios de las Criptas
  { id: 'mob_cata_demon_1', type: 'demon', regionId: 'forgotten_catacombs', tier: 'normal', packId: 'pack_cata_demons', homeX: -67, homeZ: 156, patrolRadius: 4.5 },
  { id: 'mob_cata_demon_2', type: 'demon', regionId: 'forgotten_catacombs', tier: 'elite', packId: 'pack_cata_demons', homeX: -77, homeZ: 158, patrolRadius: 4.5 },
  // Jefe de Mazmorra (3 Fases): Señor de las Catacumbas
  { id: 'boss_catacomb_lord', type: 'catacomb_lord', regionId: 'forgotten_catacombs', tier: 'boss', homeX: -72, homeZ: 172, patrolRadius: 4.2 },

  // === REGIÓN 6: TIERRAS DEL ABISMO (Nv. 8–12) ===
  { id: 'mob_abyss_demon_1', type: 'demon', regionId: 'abyssal_lands', tier: 'elite', packId: 'pack_abyss_demons', homeX: 70, homeZ: 136, patrolRadius: 5.0 },
  { id: 'mob_abyss_demon_2', type: 'demon', regionId: 'abyssal_lands', tier: 'elite', packId: 'pack_abyss_demons', homeX: 84, homeZ: 138, patrolRadius: 5.0 },
  { id: 'mob_abyss_demon_champ', type: 'demon', regionId: 'abyssal_lands', tier: 'champion', packId: 'pack_abyss_demons', homeX: 76, homeZ: 149, patrolRadius: 5.0 },
  { id: 'mob_abyss_golem', type: 'golem', regionId: 'abyssal_lands', tier: 'champion', homeX: 78, homeZ: 157, patrolRadius: 3.8 },
  // Jefe Mundial Final (3 Fases): Señor Abisal Malakor
  { id: 'boss_malakor', type: 'abyssal_lord', regionId: 'abyssal_lands', tier: 'world_boss', homeX: 78, homeZ: 170, patrolRadius: 4.5 },
];
