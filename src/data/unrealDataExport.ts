import { CHARACTER_CLASSES, CLASS_LIST, CharacterClassDefinition } from '../classes/classDefinitions';
import {
  ALL_REGION_IDS,
  DYNAMIC_WORLD_EVENTS,
  DynamicWorldEventDef,
  HIDDEN_CHESTS,
  POINTS_OF_INTEREST,
  WORLD_PORTALS,
  WORLD_ZONES,
  WorldZoneDefinition,
} from '../maps/mapDefinitions';
import { ITEM_CATALOG, ItemDefinition } from '../items/itemCatalog';
import {
  INITIAL_MONSTER_SPAWNS,
  MONSTER_ARCHETYPES,
  MonsterArchetype,
  MonsterSpawnPoint,
} from '../monsters/monsterDefinitions';
import { WORLD_NPCS, NpcDefinition } from '../npc/npcDefinitions';
import { INITIAL_QUESTS, QuestDefinition } from '../quests/questDefinitions';
import { ALL_SKILLS, SkillDefinition } from '../skills/skillDefinitions';
import { HERO_GLB_MANIFEST, MONSTER_GLB_MANIFEST } from '../characters/modelAssetRegistry';

export const AETHERION_SCHEMA_VERSION = '2.0.0-ue5.9';

/**
 * Unreal Engine 5.9 UDataTable JSON row contract:
 * Every row MUST expose a unique `Name` field (FName RowName in UE DataTable importer).
 */
export interface UEClassDataRow {
  Name: string;
  DisplayName: string;
  Title: string;
  Role: string;
  IsHybrid: boolean;
  HybridOrigin: string;
  CombatStyle: string;
  PrimaryStat: string;
  BaseStrength: number;
  BaseAgility: number;
  BaseIntelligence: number;
  BaseVitality: number;
  BaseMoveSpeedCmPerSec: number;
  AttackRangeCm: number;
  AttackCooldownSec: number;
  SkillRowNames: string[];
  SkeletalMeshAssetHint: string;
}

export interface UESkillDataRow {
  Name: string;
  DisplayName: string;
  ClassRowName: string;
  Hotkey: string;
  ManaCost: number;
  CooldownSec: number;
  RangeCm: number;
  AoeRadiusCm: number;
  DamageMultiplier: number;
  BonusFlatDamage: number;
  EffectType: string;
  BuffDurationSec: number;
  DefenseBonus: number;
  HealAmount: number;
  VfxHexColor: string;
  Description: string;
}

export interface UEItemDataRow {
  Name: string;
  DisplayName: string;
  Category: string;
  Rarity: string;
  EquipSlot: string;
  Stackable: boolean;
  MaxStack: number;
  BuyPriceGold: number;
  SellPriceGold: number;
  BonusAttack: number;
  BonusDefense: number;
  BonusMaxHp: number;
  BonusMaxMp: number;
  BonusCritChance: number;
  BonusMoveSpeedCmPerSec: number;
  HpRestore: number;
  MpRestore: number;
  Upgradeable: boolean;
  VisualAssetKey: string;
  Description: string;
}

export interface UEMonsterDataRow {
  Name: string;
  DisplayName: string;
  Title: string;
  IsBoss: boolean;
  Level: number;
  MaxHp: number;
  Attack: number;
  Defense: number;
  MoveSpeedCmPerSec: number;
  AggroRadiusCm: number;
  LeashRadiusCm: number;
  AttackRangeCm: number;
  AttackCooldownSec: number;
  TelegraphDurationSec: number;
  ExpReward: number;
  GoldMin: number;
  GoldMax: number;
  RespawnSeconds: number;
  BehaviorPolicy: string;
  MeshScale: number;
  SkeletalMeshAssetHint: string;
  LootDropItemIds: string[];
}

export interface UEQuestDataRow {
  Name: string;
  Title: string;
  RegionRowName: string;
  GiverNpcId: string;
  ObjectiveType: string;
  TargetId: string;
  TargetLabel: string;
  RequiredCount: number;
  RewardExp: number;
  RewardGold: number;
  RewardItemRowName: string;
  Description: string;
}

export interface UERegionDataRow {
  Name: string;
  DisplayName: string;
  ShortName: string;
  SafeZone: boolean;
  LevelRange: string;
  BoundsMinXCm: number;
  BoundsMaxXCm: number;
  BoundsMinYCm: number;
  BoundsMaxYCm: number;
  WaypointXCm: number;
  WaypointYCm: number;
  DefaultWeather: string;
  WeatherPool: string[];
  Description: string;
}

export interface UnrealDataTablesBundle {
  schemaVersion: string;
  targetUnrealVersion: '5.9';
  coordinateScaleNote: string;
  generatedAt: string;
  tables: {
    DT_Classes: UEClassDataRow[];
    DT_Skills: UESkillDataRow[];
    DT_Items: UEItemDataRow[];
    DT_Monsters: UEMonsterDataRow[];
    DT_Quests: UEQuestDataRow[];
    DT_Regions: UERegionDataRow[];
  };
}

export interface AetherionWorldCatalog {
  schemaVersion: string;
  gameTitle: string;
  summary: {
    classesCount: number;
    hybridClassesCount: number;
    skillsCount: number;
    itemsCount: number;
    monsterSpeciesCount: number;
    monsterSpawnsCount: number;
    npcsCount: number;
    questsCount: number;
    regionsCount: number;
    portalsCount: number;
    dynamicEventsCount: number;
  };
  classes: CharacterClassDefinition[];
  skills: SkillDefinition[];
  items: ItemDefinition[];
  monsters: MonsterArchetype[];
  spawns: MonsterSpawnPoint[];
  npcs: NpcDefinition[];
  quests: QuestDefinition[];
  regions: WorldZoneDefinition[];
  worldEvents: DynamicWorldEventDef[];
  unrealDataTables: UnrealDataTablesBundle;
}

/** Three.js uses meters (1 unit = 1m); Unreal Engine uses centimeters (100 uu = 1m). */
const METERS_TO_UE_CM = 100;

export function buildUnrealDataTables(): UnrealDataTablesBundle {
  const DT_Classes: UEClassDataRow[] = CLASS_LIST.map((cls) => ({
    Name: cls.id,
    DisplayName: cls.name,
    Title: cls.title,
    Role: cls.role,
    IsHybrid: cls.isHybrid,
    HybridOrigin: cls.hybridOrigin ?? '',
    CombatStyle: cls.combatStyle,
    PrimaryStat: cls.primaryStat,
    BaseStrength: cls.baseAttributes.strength,
    BaseAgility: cls.baseAttributes.agility,
    BaseIntelligence: cls.baseAttributes.intelligence,
    BaseVitality: cls.baseAttributes.vitality,
    BaseMoveSpeedCmPerSec: Math.round(cls.baseMoveSpeed * METERS_TO_UE_CM),
    AttackRangeCm: Math.round(cls.attackRange * METERS_TO_UE_CM),
    AttackCooldownSec: cls.attackCooldown,
    SkillRowNames: [...cls.skillIds],
    SkeletalMeshAssetHint: HERO_GLB_MANIFEST[cls.id]?.glbPath ?? '',
  }));

  const DT_Skills: UESkillDataRow[] = ALL_SKILLS.map((sk) => ({
    Name: sk.id,
    DisplayName: sk.name,
    ClassRowName: sk.classId,
    Hotkey: sk.hotkey,
    ManaCost: sk.manaCost,
    CooldownSec: sk.cooldown,
    RangeCm: Math.round(sk.range * METERS_TO_UE_CM),
    AoeRadiusCm: Math.round((sk.aoeRadius ?? 0) * METERS_TO_UE_CM),
    DamageMultiplier: sk.damageMultiplier,
    BonusFlatDamage: sk.bonusFlatDamage,
    EffectType: sk.effectType,
    BuffDurationSec: sk.buffDuration ?? 0,
    DefenseBonus: sk.defenseBonus ?? 0,
    HealAmount: sk.healAmount ?? 0,
    VfxHexColor: sk.vfxColor,
    Description: sk.description,
  }));

  const DT_Items: UEItemDataRow[] = Object.values(ITEM_CATALOG).map((item) => ({
    Name: item.id,
    DisplayName: item.name,
    Category: item.category,
    Rarity: item.rarity,
    EquipSlot: item.equipSlot ?? 'none',
    Stackable: item.stackable,
    MaxStack: item.maxStack,
    BuyPriceGold: item.price,
    SellPriceGold: item.sellPrice,
    BonusAttack: item.stats?.attack ?? 0,
    BonusDefense: item.stats?.defense ?? 0,
    BonusMaxHp: item.stats?.maxHp ?? 0,
    BonusMaxMp: item.stats?.maxMp ?? 0,
    BonusCritChance: item.stats?.critChance ?? 0,
    BonusMoveSpeedCmPerSec: Math.round((item.stats?.moveSpeedBonus ?? 0) * METERS_TO_UE_CM),
    HpRestore: item.consumeEffect?.hpRestore ?? 0,
    MpRestore: item.consumeEffect?.mpRestore ?? 0,
    Upgradeable: Boolean(item.upgradeable),
    VisualAssetKey: item.visualKey ?? '',
    Description: item.description,
  }));

  const DT_Monsters: UEMonsterDataRow[] = Object.values(MONSTER_ARCHETYPES).map((mob) => ({
    Name: mob.id,
    DisplayName: mob.name,
    Title: mob.title ?? '',
    IsBoss: Boolean(mob.isBoss),
    Level: mob.level,
    MaxHp: mob.maxHp,
    Attack: mob.attack,
    Defense: mob.defense,
    MoveSpeedCmPerSec: Math.round(mob.moveSpeed * METERS_TO_UE_CM),
    AggroRadiusCm: Math.round(mob.aggroRadius * METERS_TO_UE_CM),
    LeashRadiusCm: Math.round(mob.leashRadius * METERS_TO_UE_CM),
    AttackRangeCm: Math.round(mob.attackRange * METERS_TO_UE_CM),
    AttackCooldownSec: mob.attackCooldown,
    TelegraphDurationSec: mob.telegraphDuration,
    ExpReward: mob.expReward,
    GoldMin: mob.goldMin,
    GoldMax: mob.goldMax,
    RespawnSeconds: mob.respawnSeconds,
    BehaviorPolicy: mob.behavior,
    MeshScale: mob.scale,
    SkeletalMeshAssetHint: MONSTER_GLB_MANIFEST[mob.id]?.glbPath ?? 'PROCEDURAL_PENDING_GLB',
    LootDropItemIds: mob.lootTable.map((l) => l.itemId),
  }));

  const DT_Quests: UEQuestDataRow[] = INITIAL_QUESTS.map((q) => ({
    Name: q.id,
    Title: q.title,
    RegionRowName: q.regionId,
    GiverNpcId: q.giverNpcId,
    ObjectiveType: q.objectiveType,
    TargetId: q.targetId,
    TargetLabel: q.targetLabel,
    RequiredCount: q.requiredCount,
    RewardExp: q.rewardExp,
    RewardGold: q.rewardGold,
    RewardItemRowName: q.rewardItemId ?? '',
    Description: q.description,
  }));

  const DT_Regions: UERegionDataRow[] = ALL_REGION_IDS.map((rid) => {
    const z = WORLD_ZONES[rid];
    return {
      Name: z.id,
      DisplayName: z.name,
      ShortName: z.shortName,
      SafeZone: z.safeZone,
      LevelRange: z.levelRange,
      BoundsMinXCm: Math.round(z.bounds.minX * METERS_TO_UE_CM),
      BoundsMaxXCm: Math.round(z.bounds.maxX * METERS_TO_UE_CM),
      BoundsMinYCm: Math.round(z.bounds.minZ * METERS_TO_UE_CM),
      BoundsMaxYCm: Math.round(z.bounds.maxZ * METERS_TO_UE_CM),
      WaypointXCm: Math.round(z.waypoint.x * METERS_TO_UE_CM),
      WaypointYCm: Math.round(z.waypoint.z * METERS_TO_UE_CM),
      DefaultWeather: z.atmosphere.defaultWeather,
      WeatherPool: [...z.atmosphere.weatherPool],
      Description: z.description,
    };
  });

  return {
    schemaVersion: AETHERION_SCHEMA_VERSION,
    targetUnrealVersion: '5.9',
    coordinateScaleNote:
      'Three.js Y-up meters (X, Z) converted to Unreal Engine Z-up centimeters (X * 100, Z * 100). Import each table array directly into a UDataTable backed by the matching FTableRowBase struct in unreal_migration/AetherionDataStructs.h.',
    generatedAt: new Date().toISOString(),
    tables: {
      DT_Classes,
      DT_Skills,
      DT_Items,
      DT_Monsters,
      DT_Quests,
      DT_Regions,
    },
  };
}

export function buildAetherionWorldCatalog(): AetherionWorldCatalog {
  const classes = Object.values(CHARACTER_CLASSES);
  const items = Object.values(ITEM_CATALOG);
  const monsters = Object.values(MONSTER_ARCHETYPES);
  const regions = ALL_REGION_IDS.map((rid) => WORLD_ZONES[rid]);

  return {
    schemaVersion: AETHERION_SCHEMA_VERSION,
    gameTitle: 'Aetherion: Crónicas de Valdris',
    summary: {
      classesCount: classes.length,
      hybridClassesCount: classes.filter((c) => c.isHybrid).length,
      skillsCount: ALL_SKILLS.length,
      itemsCount: items.length,
      monsterSpeciesCount: monsters.length,
      monsterSpawnsCount: INITIAL_MONSTER_SPAWNS.length,
      npcsCount: WORLD_NPCS.length,
      questsCount: INITIAL_QUESTS.length,
      regionsCount: regions.length,
      portalsCount: WORLD_PORTALS.length,
      dynamicEventsCount: DYNAMIC_WORLD_EVENTS.length + HIDDEN_CHESTS.length * 0 + POINTS_OF_INTEREST.length * 0,
    },
    classes,
    skills: ALL_SKILLS,
    items,
    monsters,
    spawns: INITIAL_MONSTER_SPAWNS,
    npcs: WORLD_NPCS,
    quests: INITIAL_QUESTS,
    regions,
    worldEvents: DYNAMIC_WORLD_EVENTS,
    unrealDataTables: buildUnrealDataTables(),
  };
}
