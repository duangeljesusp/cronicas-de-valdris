import { create } from 'zustand';
import {
  DEFAULT_CAMERA_MAX_ZOOM,
  DEFAULT_CAMERA_MIN_ZOOM,
  DEFAULT_CAMERA_ZOOM,
  clampCameraZoom,
  normalizeAngleRad,
} from '../camera/isometricCameraController';
import { BaseAttributes, CHARACTER_CLASSES, CharacterClassId } from '../classes/classDefinitions';
import {
  CharacterAppearance,
  getDefaultAppearanceForClass,
  GraphicsQuality,
} from '../characters/characterAppearance';
import {
  applyExperienceGain,
  calculateDerivedStats,
  DerivedCombatStats,
  getExpForNextLevel,
} from '../combat/combatMath';
import { CharacterSaveData, persistenceService } from '../database/persistenceService';
import { EquipmentState } from '../equipment/equipmentSystem';
import {
  addItemToList,
  createItemUid,
  MAX_INVENTORY_SLOTS,
  MAX_WAREHOUSE_SLOTS,
  moveItemInInventory,
  removeItemByUid,
} from '../inventory/inventoryLogic';
import { EquipSlot, InventoryItemInstance, ITEM_CATALOG } from '../items/itemCatalog';
import {
  getZoneAtPosition,
  normalizeZoneId,
  RegionId,
  WeatherType,
  WORLD_ZONES,
  ZoneId,
} from '../maps/mapDefinitions';
import { MonsterRuntimeState } from '../monsters/monsterDefinitions';
import { INITIAL_QUESTS, QuestProgressState } from '../quests/questDefinitions';
import {
  detectDeviceCapabilities,
  DeviceCapabilities,
  GRAPHICS_PROFILES,
} from '../performance/mobilePerformanceEngine';
import { ALL_SKILLS } from '../skills/skillDefinitions';

export type { GraphicsQuality };
export type GameScreenState = 'title' | 'character_creation' | 'playing' | 'paused' | 'gameover';

export type ActivePanelId =
  | 'none'
  | 'inventory'
  | 'skills'
  | 'quests'
  | 'character'
  | 'world_map'
  | 'bestiary'
  | 'social'
  | 'settings';

export interface ToastNotice {
  id: number;
  text: string;
  tone: 'gold' | 'info' | 'combat' | 'warning';
}

export interface CombatLogEntry {
  id: number;
  time: string;
  text: string;
  tone: 'combat' | 'gold' | 'info' | 'danger';
}

export type FloatingDamageTone =
  | 'damage'
  | 'crit'
  | 'heal'
  | 'block'
  | 'dodge'
  | 'stun'
  | 'frost'
  | 'poison'
  | 'buff'
  | 'debuff'
  | 'player_hurt';

export interface FloatingDamageEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  tone?: FloatingDamageTone;
  isCrit?: boolean;
  isHeal?: boolean;
  isPlayerHurt?: boolean;
}

export interface AudioChannelVolumes {
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  creatures: number;
  ui: number;
}

export interface ActiveWorldEventState {
  id: string;
  title: string;
  description: string;
  regionId: RegionId;
  x: number;
  z: number;
  remainingSec: number;
  defeated: number;
  required: number;
}

export interface MinimapMonsterEntry {
  id: string;
  x: number;
  z: number;
  alive: boolean;
  type: string;
  tier?: string;
  isBoss?: boolean;
}

export interface GameState {
  screen: GameScreenState;
  activePanel: ActivePanelId;
  activeNpcId: string | null;
  hasSavedCharacter: boolean;

  // Player identity & progression
  name: string;
  classId: CharacterClassId;
  appearance: CharacterAppearance;
  level: number;
  exp: number;
  expToNext: number;
  hp: number;
  mp: number;
  gold: number;
  statPoints: number;
  attributes: BaseAttributes;
  derived: DerivedCombatStats;
  killsCount: number;

  // Spatial, zone, exploration & living world atmosphere
  playerPos: { x: number; z: number };
  currentZone: ZoneId;
  discoveredRegions: RegionId[];
  discoveredPois: string[];
  weather: WeatherType;
  timeOfDayHours: number;
  activeStreamedRegions: RegionId[];
  activeWorldEvent: ActiveWorldEventState | null;

  // Combat & target state
  selectedMonsterId: string | null;
  selectedMonsterSnapshot: MonsterRuntimeState | null;
  activeBossSnapshot: MonsterRuntimeState | null;
  skillCooldowns: Record<string, number>;
  basicAttackCooldown: number;
  dodgeCooldown: number;
  isBlocking: boolean;
  parryWindowRemaining: number;
  counterReadyRemaining: number;
  aegisBuffRemaining: number;
  aegisDefenseBonus: number;
  playerSlowTimer: number;
  playerStunTimer: number;
  mounted: boolean;
  autoCombatEnabled: boolean;

  // Character creation 3D preview controls
  previewClassId: CharacterClassId;
  previewWingsOnCreate: boolean;
  previewHeroYawOffset: number;

  // Minimap actor snapshots (updated throttled <= 8Hz)
  minimapMonsters: MinimapMonsterEntry[];

  // Inventory, Equipment & Warehouse
  inventory: InventoryItemInstance[];
  warehouse: InventoryItemInstance[];
  equipment: EquipmentState;

  // Quests
  quests: Record<string, QuestProgressState>;

  // Notifications, Combat Log & Feedback
  toasts: ToastNotice[];
  combatLog: CombatLogEntry[];
  floatingDamages: FloatingDamageEvent[];

  // Settings & Controls
  graphicsQuality: GraphicsQuality;
  manualQualityOverride: boolean;
  dynamicResolutionEnabled: boolean;
  batterySaverMode: boolean;
  showPerfMonitor: boolean;
  deviceCapabilities: DeviceCapabilities;
  muted: boolean;
  audioVolumes: AudioChannelVolumes;
  cameraShakeIntensity: number;
  touchControlsEnabled: boolean;
  cameraZoom: number;
  cameraMinZoom: number;
  cameraMaxZoom: number;
  cameraYawOffset: number;
  touchRotateEnabled: boolean;
  hudHidden: boolean;
  mobilePlayerExpanded: boolean;

  // Actions
  setScreen: (screen: GameScreenState) => void;
  setActivePanel: (panel: ActivePanelId) => void;
  openNpcDialog: (npcId: string) => void;
  closeNpcDialog: () => void;

  createNewCharacter: (
    name: string,
    classId: CharacterClassId,
    customAppearance?: CharacterAppearance,
  ) => void;
  setCharacterAppearance: (appearance: CharacterAppearance) => void;
  loadSavedCharacter: () => boolean;
  saveProgress: (silent?: boolean) => boolean;
  respawnInCity: () => void;

  syncWorldFrame: (payload: {
    playerX: number;
    playerZ: number;
    selectedMonster: MonsterRuntimeState | null;
    activeBoss: MonsterRuntimeState | null;
    minimapMonsters: MinimapMonsterEntry[];
    dt: number;
  }) => void;

  discoverRegion: (regionId: RegionId) => boolean;
  discoverPoi: (poiId: string, name: string) => boolean;
  setEnvironmentState: (weather: WeatherType, timeOfDayHours: number, streamedRegions: RegionId[]) => void;
  setActiveWorldEvent: (evt: ActiveWorldEventState | null) => void;
  applyPlayerDebuff: (slowSec: number, stunSec: number) => void;

  setSelectedMonsterId: (id: string | null) => void;
  triggerSkillCooldown: (
    skillId: string,
    duration: number,
    manaCost: number,
    aegisDuration?: number,
    defenseBonus?: number,
  ) => void;
  triggerBasicAttackCooldown: (duration: number) => void;
  triggerDodgeCooldown: (duration: number) => void;
  setDefensiveState: (payload: {
    isBlocking?: boolean;
    parryWindowRemaining?: number;
    counterReadyRemaining?: number;
  }) => void;
  damagePlayer: (amount: number) => void;
  healPlayer: (hpAmt: number, mpAmt?: number) => void;
  switchCharacterClass: (classId: CharacterClassId) => void;

  grantRewards: (payload: {
    exp?: number;
    gold?: number;
    items?: { itemId: string; quantity: number }[];
    killedMonsterType?: string;
    collectedItemId?: string;
  }) => void;

  equipItem: (uid: string) => void;
  unequipSlot: (slot: EquipSlot) => void;
  useConsumableByUid: (uid: string) => boolean;
  useQuickPotion: (kind: 'hp' | 'mp') => boolean;
  moveInventoryItem: (fromIndex: number, toIndex: number) => void;
  buyItemFromNpc: (itemId: string) => boolean;
  sellItemToNpc: (uid: string) => boolean;
  upgradeEquippedSlot: (slot: EquipSlot) => boolean;
  depositToWarehouse: (uid: string) => boolean;
  withdrawFromWarehouse: (uid: string) => boolean;
  spendGold: (amount: number) => boolean;
  removeInventoryItemForTrade: (uid: string, quantity?: number) => InventoryItemInstance | null;
  receiveMarketItem: (itemId: string, quantity: number, upgradeLevel: number, costGold: number) => boolean;
  restoreCancelledMarketItem: (itemId: string, quantity: number, upgradeLevel: number) => boolean;

  allocateAttribute: (attr: keyof BaseAttributes) => void;
  toggleMount: () => void;
  toggleAutoCombat: () => void;
  setAutoCombat: (enabled: boolean) => void;
  setPreviewClassId: (classId: CharacterClassId) => void;
  setPreviewWingsOnCreate: (enabled: boolean) => void;
  rotatePreviewHero: (deltaRad: number) => void;

  acceptQuest: (questId: string) => void;
  completeQuest: (questId: string) => void;
  recordNpcTalk: (npcId: string) => void;

  pushToast: (text: string, tone?: ToastNotice['tone']) => void;
  pushCombatLog: (text: string, tone?: CombatLogEntry['tone']) => void;
  pushFloatingDamage: (evt: Omit<FloatingDamageEvent, 'id'>) => void;
  setGraphicsQuality: (q: GraphicsQuality, manual?: boolean) => void;
  resetAutoGraphicsQuality: () => void;
  setDynamicResolutionEnabled: (enabled: boolean) => void;
  setBatterySaverMode: (enabled: boolean) => void;
  setShowPerfMonitor: (enabled: boolean) => void;
  refreshDeviceCapabilities: (caps: DeviceCapabilities) => void;
  toggleMute: () => void;
  setAudioVolume: (channel: keyof AudioChannelVolumes, value: number) => void;
  setCameraShakeIntensity: (value: number) => void;
  setTouchControlsEnabled: (enabled: boolean) => void;
  setCameraZoom: (zoom: number) => void;
  adjustZoom: (delta: number) => void;
  setCameraZoomLimits: (minZoom: number, maxZoom: number) => void;
  adjustCameraYaw: (deltaRad: number) => void;
  resetCamera: () => void;
  setTouchRotateEnabled: (enabled: boolean) => void;
  toggleHudHidden: () => void;
  toggleMobilePlayerExpanded: () => void;
}

let toastIdCounter = 1;
let dmgIdCounter = 1;
let logIdCounter = 1;

function formatLogTime(): string {
  const now = new Date();
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${m}:${s}`;
}

function buildStarterEquipment(): EquipmentState {
  return {
    weapon: { uid: createItemUid('eq_w'), itemId: 'iron_greatsword', quantity: 1, upgradeLevel: 0 },
    armor: { uid: createItemUid('eq_a'), itemId: 'valdris_plate', quantity: 1, upgradeLevel: 0 },
    helm: { uid: createItemUid('eq_h'), itemId: 'steel_helm', quantity: 1, upgradeLevel: 0 },
    gloves: { uid: createItemUid('eq_g'), itemId: 'iron_gauntlets', quantity: 1, upgradeLevel: 0 },
    boots: { uid: createItemUid('eq_b'), itemId: 'iron_greaves', quantity: 1, upgradeLevel: 0 },
    cape: { uid: createItemUid('eq_c'), itemId: 'crimson_cape', quantity: 1, upgradeLevel: 0 },
  };
}

function buildStarterInventory(): InventoryItemInstance[] {
  return [
    { uid: createItemUid('inv'), itemId: 'hp_potion_small', quantity: 6, upgradeLevel: 0 },
    { uid: createItemUid('inv'), itemId: 'mp_potion_small', quantity: 4, upgradeLevel: 0 },
    { uid: createItemUid('inv'), itemId: 'forge_crystal', quantity: 2, upgradeLevel: 0 },
    { uid: createItemUid('inv'), itemId: 'aether_wings', quantity: 1, upgradeLevel: 0 },
  ];
}

function buildInitialQuests(): Record<string, QuestProgressState> {
  const map: Record<string, QuestProgressState> = {};
  for (const q of INITIAL_QUESTS) {
    map[q.id] = { questId: q.id, status: 'available', progress: 0 };
  }
  return map;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 900 || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

const GFX_PREFS_KEY = 'valdris_mobile_gfx_prefs_v1';
const AUDIO_PREFS_KEY = 'valdris_audio_camera_prefs_v1';

interface SavedGfxPrefs {
  graphicsQuality?: GraphicsQuality;
  manualQualityOverride?: boolean;
  dynamicResolutionEnabled?: boolean;
  batterySaverMode?: boolean;
}

interface SavedAudioCameraPrefs {
  muted?: boolean;
  audioVolumes?: Partial<AudioChannelVolumes>;
  cameraShakeIntensity?: number;
}

function loadGfxPrefs(): SavedGfxPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GFX_PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SavedGfxPrefs;
  } catch {
    return {};
  }
}

function saveGfxPrefs(prefs: SavedGfxPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GFX_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function loadAudioCameraPrefs(): SavedAudioCameraPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SavedAudioCameraPrefs;
  } catch {
    return {};
  }
}

function saveAudioCameraPrefs(prefs: SavedAudioCameraPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

const initialDeviceCaps = detectDeviceCapabilities();
const savedGfxPrefs = loadGfxPrefs();
const savedAudioPrefs = loadAudioCameraPrefs();
const initialAudioVolumes: AudioChannelVolumes = {
  master: savedAudioPrefs.audioVolumes?.master ?? 0.85,
  music: savedAudioPrefs.audioVolumes?.music ?? 0.45,
  sfx: savedAudioPrefs.audioVolumes?.sfx ?? 0.9,
  ambient: savedAudioPrefs.audioVolumes?.ambient ?? 0.55,
  creatures: savedAudioPrefs.audioVolumes?.creatures ?? 0.8,
  ui: savedAudioPrefs.audioVolumes?.ui ?? 0.85,
};
const initialCameraShake =
  typeof savedAudioPrefs.cameraShakeIntensity === 'number'
    ? Math.max(0, Math.min(1, savedAudioPrefs.cameraShakeIntensity))
    : initialDeviceCaps.isMobile
      ? 0.55
      : 0.85;
const initialGraphicsQuality: GraphicsQuality =
  savedGfxPrefs.manualQualityOverride && savedGfxPrefs.graphicsQuality
    ? savedGfxPrefs.graphicsQuality
    : initialDeviceCaps.recommendedQuality;
const initialBatterySaver =
  typeof savedGfxPrefs.batterySaverMode === 'boolean'
    ? savedGfxPrefs.batterySaverMode
    : initialDeviceCaps.tier === 'android_basic';
const initialDrsEnabled =
  typeof savedGfxPrefs.dynamicResolutionEnabled === 'boolean'
    ? savedGfxPrefs.dynamicResolutionEnabled
    : true;

const initialClass = CHARACTER_CLASSES.knight;
const initialEquipment = buildStarterEquipment();
const initialDerived = calculateDerivedStats('knight', 1, initialClass.baseAttributes, initialEquipment, 0);

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'title',
  activePanel: 'none',
  activeNpcId: null,
  hasSavedCharacter: Boolean(persistenceService.loadCharacter()),

  name: 'Valen',
  classId: 'knight',
  appearance: getDefaultAppearanceForClass('knight'),
  level: 1,
  exp: 0,
  expToNext: getExpForNextLevel(1),
  hp: initialDerived.maxHp,
  mp: initialDerived.maxMp,
  gold: 240,
  statPoints: 2,
  attributes: { ...initialClass.baseAttributes },
  derived: initialDerived,
  killsCount: 0,

  playerPos: { x: 0, z: 6.2 },
  currentZone: 'valdris_city',
  discoveredRegions: ['valdris_city'],
  discoveredPois: ['poi_valdris_plaza'],
  weather: 'clear',
  timeOfDayHours: 10.5,
  activeStreamedRegions: ['valdris_city', 'whispering_forest'],
  activeWorldEvent: null,

  selectedMonsterId: null,
  selectedMonsterSnapshot: null,
  activeBossSnapshot: null,
  skillCooldowns: Object.fromEntries(ALL_SKILLS.map((s) => [s.id, 0])),
  basicAttackCooldown: 0,
  dodgeCooldown: 0,
  isBlocking: false,
  parryWindowRemaining: 0,
  counterReadyRemaining: 0,
  aegisBuffRemaining: 0,
  aegisDefenseBonus: 0,
  playerSlowTimer: 0,
  playerStunTimer: 0,
  mounted: false,
  autoCombatEnabled: false,
  previewClassId: 'knight',
  previewWingsOnCreate: false,
  previewHeroYawOffset: 0,

  minimapMonsters: [],

  inventory: buildStarterInventory(),
  warehouse: [
    { uid: createItemUid('wh'), itemId: 'hp_potion_major', quantity: 2, upgradeLevel: 0 },
  ],
  equipment: initialEquipment,

  quests: buildInitialQuests(),

  toasts: [],
  combatLog: [
    {
      id: ++logIdCounter,
      time: formatLogTime(),
      text: 'Crónicas de Valdris iniciadas. Explora la Ciudadela o cruza al Bosque de los Susurros.',
      tone: 'info',
    },
  ],
  floatingDamages: [],

  graphicsQuality: initialGraphicsQuality,
  manualQualityOverride: Boolean(savedGfxPrefs.manualQualityOverride),
  dynamicResolutionEnabled: initialDrsEnabled,
  batterySaverMode: initialBatterySaver,
  showPerfMonitor: false,
  deviceCapabilities: initialDeviceCaps,
  muted: Boolean(savedAudioPrefs.muted),
  audioVolumes: initialAudioVolumes,
  cameraShakeIntensity: initialCameraShake,
  touchControlsEnabled: detectTouchDevice(),
  cameraZoom: DEFAULT_CAMERA_ZOOM,
  cameraMinZoom: DEFAULT_CAMERA_MIN_ZOOM,
  cameraMaxZoom: DEFAULT_CAMERA_MAX_ZOOM,
  cameraYawOffset: 0,
  touchRotateEnabled: true,
  hudHidden: false,
  mobilePlayerExpanded: false,

  setScreen: (screen) => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = screen === 'character_creation' ? 'title' : screen;
    }
    set({ screen, activePanel: screen === 'playing' ? get().activePanel : 'none', activeNpcId: null });
  },

  setActivePanel: (panel) =>
    set((s) => ({
      activePanel: s.activePanel === panel ? 'none' : panel,
      activeNpcId: panel !== 'none' ? null : s.activeNpcId,
    })),

  openNpcDialog: (npcId) => {
    get().recordNpcTalk(npcId);
    set({ activeNpcId: npcId, activePanel: 'none' });
  },

  closeNpcDialog: () => set({ activeNpcId: null }),

  createNewCharacter: (rawName, classId, customAppearance) => {
    const cleanName = rawName.trim();
    const cls = CHARACTER_CLASSES[classId];
    const eq = buildStarterEquipment();
    const chosenAppearance = customAppearance
      ? { ...customAppearance }
      : getDefaultAppearanceForClass(classId);
    const derived = calculateDerivedStats(classId, 1, cls.baseAttributes, eq, 0);
    const quests = buildInitialQuests();
    // Auto-activate the first introductory quest so players have immediate guidance
    quests.quest_blacksmith_audience = {
      questId: 'quest_blacksmith_audience',
      status: 'active',
      progress: 0,
    };
    quests.quest_prairie_hunt = {
      questId: 'quest_prairie_hunt',
      status: 'active',
      progress: 0,
    };

    if (typeof document !== 'undefined') {
      document.body.dataset.state = 'playing';
    }

    set({
      screen: 'playing',
      activePanel: 'none',
      activeNpcId: null,
      name: cleanName,
      classId,
      appearance: chosenAppearance,
      level: 1,
      exp: 0,
      expToNext: getExpForNextLevel(1),
      hp: derived.maxHp,
      mp: derived.maxMp,
      gold: 240,
      statPoints: 2,
      attributes: { ...cls.baseAttributes },
      derived,
      killsCount: 0,
      playerPos: { x: 0, z: 6.2 },
      currentZone: 'valdris_city',
      discoveredRegions: ['valdris_city'],
      discoveredPois: ['poi_valdris_plaza'],
      selectedMonsterId: null,
      selectedMonsterSnapshot: null,
      activeBossSnapshot: null,
      skillCooldowns: Object.fromEntries(ALL_SKILLS.map((s) => [s.id, 0])),
      basicAttackCooldown: 0,
      dodgeCooldown: 0,
      isBlocking: false,
      parryWindowRemaining: 0,
      counterReadyRemaining: 0,
      aegisBuffRemaining: 0,
      aegisDefenseBonus: 0,
      playerSlowTimer: 0,
      playerStunTimer: 0,
      mounted: false,
      autoCombatEnabled: false,
      previewClassId: classId,
      inventory: buildStarterInventory(),
      warehouse: [
        { uid: createItemUid('wh'), itemId: 'hp_potion_major', quantity: 2, upgradeLevel: 0 },
      ],
      equipment: eq,
      quests,
      combatLog: [
        {
          id: ++logIdCounter,
          time: formatLogTime(),
          text: `${cleanName} ha jurado lealtad al Bastión de Valdris.`,
          tone: 'gold',
        },
      ],
    });
    get().saveProgress(true);
    get().pushToast(`¡Bienvenido a Valdris, ${cleanName}!`, 'gold');
  },

  setCharacterAppearance: (appearance) => {
    set({ appearance: { ...appearance } });
    get().saveProgress(true);
  },

  loadSavedCharacter: () => {
    const saved = persistenceService.loadCharacter();
    if (!saved) return false;
    const validClassId: CharacterClassId = CHARACTER_CLASSES[saved.classId] ? saved.classId : 'knight';
    const derived = calculateDerivedStats(
      validClassId,
      saved.level,
      saved.attributes,
      saved.equipment,
      0,
    );
    const zone = getZoneAtPosition(saved.position.x, saved.position.z);
    if (typeof document !== 'undefined') {
      document.body.dataset.state = 'playing';
    }
    set({
      screen: 'playing',
      activePanel: 'none',
      activeNpcId: null,
      hasSavedCharacter: true,
      name: saved.name,
      classId: validClassId,
      appearance: saved.appearance ?? getDefaultAppearanceForClass(validClassId),
      previewClassId: validClassId,
      level: saved.level,
      exp: saved.exp,
      expToNext: getExpForNextLevel(saved.level),
      hp: Math.min(derived.maxHp, Math.max(1, saved.hp)),
      mp: Math.min(derived.maxMp, Math.max(0, saved.mp)),
      gold: saved.gold,
      statPoints: saved.statPoints,
      attributes: saved.attributes,
      derived,
      killsCount: saved.killsCount ?? 0,
      playerPos: saved.position,
      currentZone: zone.id,
      discoveredRegions: saved.discoveredRegions?.length
        ? Array.from(new Set(saved.discoveredRegions.map((r) => normalizeZoneId(r))))
        : ['valdris_city', zone.id],
      discoveredPois: saved.discoveredPois?.length ? saved.discoveredPois : ['poi_valdris_plaza'],
      inventory: saved.inventory,
      warehouse: saved.warehouse ?? [],
      equipment: saved.equipment,
      quests: { ...buildInitialQuests(), ...saved.quests },
      selectedMonsterId: null,
      selectedMonsterSnapshot: null,
      skillCooldowns: Object.fromEntries(ALL_SKILLS.map((s) => [s.id, 0])),
      basicAttackCooldown: 0,
      dodgeCooldown: 0,
      isBlocking: false,
      parryWindowRemaining: 0,
      counterReadyRemaining: 0,
      aegisBuffRemaining: 0,
      aegisDefenseBonus: 0,
      playerSlowTimer: 0,
      playerStunTimer: 0,
    });
    get().pushToast(`Partida cargada: ${saved.name} (Nv. ${saved.level})`, 'info');
    return true;
  },

  saveProgress: (silent = false) => {
    const s = get();
    const payload: CharacterSaveData = {
      version: 2,
      savedAt: new Date().toISOString(),
      name: s.name,
      classId: s.classId,
      appearance: s.appearance,
      level: s.level,
      exp: s.exp,
      hp: Math.round(s.hp),
      mp: Math.round(s.mp),
      gold: s.gold,
      statPoints: s.statPoints,
      attributes: s.attributes,
      position: { x: Number(s.playerPos.x.toFixed(2)), z: Number(s.playerPos.z.toFixed(2)) },
      inventory: s.inventory,
      warehouse: s.warehouse,
      equipment: s.equipment,
      quests: s.quests,
      killsCount: s.killsCount,
      discoveredRegions: s.discoveredRegions,
      discoveredPois: s.discoveredPois,
    };
    const ok = persistenceService.saveCharacter(payload);
    if (ok) {
      set({ hasSavedCharacter: true });
      if (!silent) {
        get().pushToast('Progreso guardado en almacenamiento local.', 'info');
      }
    }
    return ok;
  },

  respawnInCity: () => {
    const s = get();
    if (typeof document !== 'undefined') {
      document.body.dataset.state = 'playing';
    }
    set({
      screen: 'playing',
      hp: s.derived.maxHp,
      mp: s.derived.maxMp,
      playerPos: { x: 0, z: 6.2 },
      currentZone: 'valdris_city',
      selectedMonsterId: null,
      selectedMonsterSnapshot: null,
      aegisBuffRemaining: 0,
      dodgeCooldown: 0,
      isBlocking: false,
      parryWindowRemaining: 0,
      counterReadyRemaining: 0,
      playerSlowTimer: 0,
      playerStunTimer: 0,
    });
    get().pushToast('Has revivido en la Ciudadela de Valdris.', 'info');
    get().saveProgress(true);
  },

  syncWorldFrame: ({ playerX, playerZ, selectedMonster, activeBoss, minimapMonsters, dt }) => {
    const s = get();
    const zone = getZoneAtPosition(playerX, playerZ);
    const nextCooldowns: Record<string, number> = {};
    for (const [k, v] of Object.entries(s.skillCooldowns)) {
      nextCooldowns[k] = Math.max(0, v - dt);
    }
    const nextBasic = Math.max(0, s.basicAttackCooldown - dt);
    const prevBuff = s.aegisBuffRemaining;
    const nextBuff = Math.max(0, prevBuff - dt);
    const nextDefBonus = nextBuff > 0 ? s.aegisDefenseBonus : 0;

    let nextDerived = s.derived;
    if ((prevBuff > 0 && nextBuff === 0) || (prevBuff === 0 && nextBuff > 0)) {
      nextDerived = calculateDerivedStats(
        s.classId,
        s.level,
        s.attributes,
        s.equipment,
        nextDefBonus,
      );
    }

    // Gentle passive regen (faster inside Valdris safe zone)
    const hpRegenRate = zone.safeZone ? 16 : 2.5;
    const mpRegenRate = zone.safeZone ? 14 : 4.0;
    const nextHp = s.hp > 0 ? Math.min(nextDerived.maxHp, s.hp + hpRegenRate * dt) : 0;
    const nextMp = Math.min(nextDerived.maxMp, s.mp + mpRegenRate * dt);

    set({
      playerPos: { x: playerX, z: playerZ },
      currentZone: zone.id,
      selectedMonsterSnapshot: selectedMonster,
      activeBossSnapshot: activeBoss,
      selectedMonsterId: selectedMonster && selectedMonster.alive ? selectedMonster.id : s.selectedMonsterId && selectedMonster ? selectedMonster.id : null,
      minimapMonsters,
      skillCooldowns: nextCooldowns,
      basicAttackCooldown: nextBasic,
      dodgeCooldown: Math.max(0, s.dodgeCooldown - dt),
      parryWindowRemaining: Math.max(0, s.parryWindowRemaining - dt),
      counterReadyRemaining: Math.max(0, s.counterReadyRemaining - dt),
      aegisBuffRemaining: nextBuff,
      aegisDefenseBonus: nextDefBonus,
      playerSlowTimer: Math.max(0, s.playerSlowTimer - dt),
      playerStunTimer: Math.max(0, s.playerStunTimer - dt),
      derived: nextDerived,
      hp: nextHp,
      mp: nextMp,
    });
  },

  discoverRegion: (regionId) => {
    const s = get();
    if (s.discoveredRegions.includes(regionId)) return false;
    const z = WORLD_ZONES[regionId];
    set({ discoveredRegions: [...s.discoveredRegions, regionId] });
    get().pushToast(`¡Región descubierta: ${z.name}!`, 'gold');
    get().pushCombatLog(`Has descubierto ${z.name} (${z.levelRange}).`, 'gold');
    get().saveProgress(true);
    return true;
  },

  discoverPoi: (poiId, name) => {
    const s = get();
    if (s.discoveredPois.includes(poiId)) return false;
    set({ discoveredPois: [...s.discoveredPois, poiId] });
    get().pushToast(`Punto de interés descubierto: ${name}`, 'info');
    return true;
  },

  setEnvironmentState: (weather, timeOfDayHours, activeStreamedRegions) =>
    set({ weather, timeOfDayHours, activeStreamedRegions }),

  setActiveWorldEvent: (activeWorldEvent) => set({ activeWorldEvent }),

  applyPlayerDebuff: (slowSec, stunSec) =>
    set((s) => ({
      playerSlowTimer: Math.max(s.playerSlowTimer, slowSec),
      playerStunTimer: Math.max(s.playerStunTimer, stunSec),
    })),

  setSelectedMonsterId: (id) => set({ selectedMonsterId: id }),

  triggerSkillCooldown: (skillId, duration, manaCost, aegisDuration, defenseBonus = 18) => {
    const s = get();
    const nextBuff = aegisDuration ? Math.max(s.aegisBuffRemaining, aegisDuration) : s.aegisBuffRemaining;
    const nextDefBonus = aegisDuration ? Math.max(s.aegisDefenseBonus, defenseBonus) : s.aegisDefenseBonus;
    const nextDerived = aegisDuration
      ? calculateDerivedStats(s.classId, s.level, s.attributes, s.equipment, nextDefBonus)
      : s.derived;
    set({
      mp: Math.max(0, s.mp - manaCost),
      skillCooldowns: { ...s.skillCooldowns, [skillId]: duration },
      aegisBuffRemaining: nextBuff,
      aegisDefenseBonus: nextDefBonus,
      derived: nextDerived,
    });
  },

  triggerBasicAttackCooldown: (duration) => set({ basicAttackCooldown: duration }),
  triggerDodgeCooldown: (duration) => set({ dodgeCooldown: duration }),
  setDefensiveState: (payload) =>
    set((s) => ({
      isBlocking: payload.isBlocking ?? s.isBlocking,
      parryWindowRemaining: payload.parryWindowRemaining ?? s.parryWindowRemaining,
      counterReadyRemaining: payload.counterReadyRemaining ?? s.counterReadyRemaining,
    })),

  damagePlayer: (amount) => {
    const s = get();
    if (s.screen !== 'playing') return;
    const nextHp = Math.max(0, s.hp - amount);
    if (nextHp <= 0) {
      if (typeof document !== 'undefined') {
        document.body.dataset.state = 'gameover';
      }
      set({ hp: 0, screen: 'gameover', activePanel: 'none', activeNpcId: null });
    } else {
      set({ hp: nextHp });
    }
  },

  healPlayer: (hpAmt, mpAmt = 0) => {
    const s = get();
    set({
      hp: Math.min(s.derived.maxHp, s.hp + hpAmt),
      mp: Math.min(s.derived.maxMp, s.mp + mpAmt),
    });
  },

  switchCharacterClass: (nextClassId) => {
    const s = get();
    const nextCls = CHARACTER_CLASSES[nextClassId];
    if (!nextCls || nextClassId === s.classId) return;
    const oldCls = CHARACTER_CLASSES[s.classId] ?? CHARACTER_CLASSES.knight;
    const spentStr = Math.max(0, s.attributes.strength - oldCls.baseAttributes.strength);
    const spentAgi = Math.max(0, s.attributes.agility - oldCls.baseAttributes.agility);
    const spentInt = Math.max(0, s.attributes.intelligence - oldCls.baseAttributes.intelligence);
    const spentVit = Math.max(0, s.attributes.vitality - oldCls.baseAttributes.vitality);
    const refundedPoints = spentStr + spentAgi + spentInt + spentVit;

    const nextAttributes: BaseAttributes = { ...nextCls.baseAttributes };
    const nextDerived = calculateDerivedStats(nextClassId, s.level, nextAttributes, s.equipment, 0);

    set({
      classId: nextClassId,
      previewClassId: nextClassId,
      attributes: nextAttributes,
      statPoints: s.statPoints + refundedPoints,
      derived: nextDerived,
      hp: nextDerived.maxHp,
      mp: nextDerived.maxMp,
      aegisBuffRemaining: 0,
      aegisDefenseBonus: 0,
      skillCooldowns: Object.fromEntries(ALL_SKILLS.map((sk) => [sk.id, 0])),
    });
    get().pushToast(
      `¡Clase cambiada a ${nextCls.name}${nextCls.isHybrid ? ' (Híbrido)' : ''}!`,
      'gold',
    );
    get().pushCombatLog(
      `Has adoptado la senda de ${nextCls.name} (${nextCls.role}).`,
      'gold',
    );
    get().saveProgress(true);
  },

  grantRewards: ({ exp = 0, gold = 0, items = [], killedMonsterType, collectedItemId }) => {
    const s = get();
    const expResult = applyExperienceGain(s.level, s.exp, exp, s.statPoints);
    let nextInventory = s.inventory;
    for (const drop of items) {
      const res = addItemToList(nextInventory, drop.itemId, drop.quantity, MAX_INVENTORY_SLOTS);
      nextInventory = res.nextList;
    }

    const nextQuests = { ...s.quests };
    for (const qDef of INITIAL_QUESTS) {
      const qState = nextQuests[qDef.id];
      if (!qState || qState.status !== 'active') continue;
      if (qDef.objectiveType === 'kill' && killedMonsterType) {
        if (qDef.targetId === 'any_monster' || qDef.targetId === killedMonsterType) {
          const nextProg = Math.min(qDef.requiredCount, qState.progress + 1);
          nextQuests[qDef.id] = {
            ...qState,
            progress: nextProg,
            status: nextProg >= qDef.requiredCount ? 'ready' : 'active',
          };
          if (nextProg >= qDef.requiredCount) {
            get().pushToast(`Misión lista para entregar: ${qDef.title}`, 'gold');
          }
        }
      }
      if (qDef.objectiveType === 'collect' && collectedItemId && qDef.targetId === collectedItemId) {
        const nextProg = Math.min(qDef.requiredCount, qState.progress + 1);
        nextQuests[qDef.id] = {
          ...qState,
          progress: nextProg,
          status: nextProg >= qDef.requiredCount ? 'ready' : 'active',
        };
        if (nextProg >= qDef.requiredCount) {
          get().pushToast(`Misión lista para entregar: ${qDef.title}`, 'gold');
        }
      }
    }

    const nextDerived = calculateDerivedStats(
      s.classId,
      expResult.level,
      s.attributes,
      s.equipment,
      s.aegisBuffRemaining > 0 ? s.aegisDefenseBonus : 0,
    );

    set({
      level: expResult.level,
      exp: expResult.exp,
      expToNext: getExpForNextLevel(expResult.level),
      statPoints: expResult.statPoints,
      derived: nextDerived,
      hp: expResult.leveledUp ? nextDerived.maxHp : s.hp,
      mp: expResult.leveledUp ? nextDerived.maxMp : s.mp,
      gold: s.gold + gold,
      inventory: nextInventory,
      quests: nextQuests,
      killsCount: killedMonsterType ? s.killsCount + 1 : s.killsCount,
    });

    if (expResult.leveledUp) {
      const msg = `¡Subiste al Nivel ${expResult.level}! (+5 puntos de atributo)`;
      get().pushToast(msg, 'gold');
      get().pushCombatLog(msg, 'gold');
    } else if (gold > 0 || exp > 0) {
      const dropNames = items
        .map((i) => ITEM_CATALOG[i.itemId]?.name)
        .filter(Boolean)
        .join(', ');
      const suffix = dropNames ? ` · Botín: ${dropNames}` : '';
      const msg = `+${exp} EXP · +${gold} Oro${suffix}`;
      get().pushToast(msg, 'combat');
      get().pushCombatLog(msg, dropNames ? 'gold' : 'combat');
    }
    get().saveProgress(true);
  },

  equipItem: (uid) => {
    const s = get();
    const inst = s.inventory.find((i) => i.uid === uid);
    if (!inst) return;
    const def = ITEM_CATALOG[inst.itemId];
    if (!def?.equipSlot) return;

    const slot = def.equipSlot;
    const prevEquipped = s.equipment[slot];
    const withoutNew = s.inventory.filter((i) => i.uid !== uid);
    const nextInv = prevEquipped ? [...withoutNew, prevEquipped] : withoutNew;
    const nextEq: EquipmentState = { ...s.equipment, [slot]: inst };
    const nextDerived = calculateDerivedStats(
      s.classId,
      s.level,
      s.attributes,
      nextEq,
      s.aegisBuffRemaining > 0 ? s.aegisDefenseBonus : 0,
    );

    set({
      inventory: nextInv,
      equipment: nextEq,
      derived: nextDerived,
      hp: Math.min(nextDerived.maxHp, s.hp),
      mp: Math.min(nextDerived.maxMp, s.mp),
    });
    get().pushToast(`Equipado: ${def.name}`, 'info');
    get().saveProgress(true);
  },

  unequipSlot: (slot) => {
    const s = get();
    const equipped = s.equipment[slot];
    if (!equipped) return;
    if (s.inventory.length >= MAX_INVENTORY_SLOTS) {
      get().pushToast('Inventario lleno. Libera espacio primero.', 'warning');
      return;
    }
    const nextEq: EquipmentState = { ...s.equipment };
    delete nextEq[slot];
    const nextInv = [...s.inventory, equipped];
    const nextDerived = calculateDerivedStats(
      s.classId,
      s.level,
      s.attributes,
      nextEq,
      s.aegisBuffRemaining > 0 ? s.aegisDefenseBonus : 0,
    );

    set({
      inventory: nextInv,
      equipment: nextEq,
      derived: nextDerived,
      hp: Math.min(nextDerived.maxHp, s.hp),
      mp: Math.min(nextDerived.maxMp, s.mp),
      mounted: slot === 'mount' ? false : s.mounted,
    });
    get().pushToast(`Desequipado: ${ITEM_CATALOG[equipped.itemId]?.name ?? slot}`, 'info');
    get().saveProgress(true);
  },

  useConsumableByUid: (uid) => {
    const s = get();
    const inst = s.inventory.find((i) => i.uid === uid);
    if (!inst) return false;
    const def = ITEM_CATALOG[inst.itemId];
    if (!def?.consumeEffect) return false;

    const { nextList } = removeItemByUid(s.inventory, uid, 1);
    const hpGain = def.consumeEffect.hpRestore ?? 0;
    const mpGain = def.consumeEffect.mpRestore ?? 0;

    set({
      inventory: nextList,
      hp: Math.min(s.derived.maxHp, s.hp + hpGain),
      mp: Math.min(s.derived.maxMp, s.mp + mpGain),
    });
    if (hpGain > 0) {
      get().pushFloatingDamage({
        x: s.playerPos.x,
        y: 2.2,
        z: s.playerPos.z,
        text: `+${hpGain} HP`,
        isHeal: true,
      });
    } else if (mpGain > 0) {
      get().pushFloatingDamage({
        x: s.playerPos.x,
        y: 2.2,
        z: s.playerPos.z,
        text: `+${mpGain} MP`,
        isHeal: true,
      });
    }
    return true;
  },

  useQuickPotion: (kind) => {
    const s = get();
    const target = s.inventory.find((inst) => {
      const def = ITEM_CATALOG[inst.itemId];
      if (!def?.consumeEffect) return false;
      return kind === 'hp' ? Boolean(def.consumeEffect.hpRestore) : Boolean(def.consumeEffect.mpRestore);
    });
    if (!target) {
      get().pushToast(
        kind === 'hp' ? 'No tienes pociones de vida.' : 'No tienes pociones de maná.',
        'warning',
      );
      return false;
    }
    return get().useConsumableByUid(target.uid);
  },

  moveInventoryItem: (fromIndex, toIndex) =>
    set((s) => ({ inventory: moveItemInInventory(s.inventory, fromIndex, toIndex) })),

  buyItemFromNpc: (itemId) => {
    const s = get();
    const def = ITEM_CATALOG[itemId];
    if (!def) return false;
    if (s.gold < def.price) {
      get().pushToast('Oro insuficiente para esta compra.', 'warning');
      return false;
    }
    const { nextList, added } = addItemToList(s.inventory, itemId, 1, MAX_INVENTORY_SLOTS);
    if (!added) {
      get().pushToast('Tu inventario está lleno.', 'warning');
      return false;
    }
    set({ gold: s.gold - def.price, inventory: nextList });
    get().pushToast(`Comprado: ${def.name} (-${def.price} Oro)`, 'gold');
    get().saveProgress(true);
    return true;
  },

  sellItemToNpc: (uid) => {
    const s = get();
    const inst = s.inventory.find((i) => i.uid === uid);
    if (!inst) return false;
    const def = ITEM_CATALOG[inst.itemId];
    if (!def) return false;
    const { nextList } = removeItemByUid(s.inventory, uid, 1);
    set({ gold: s.gold + def.sellPrice, inventory: nextList });
    get().pushToast(`Vendido: ${def.name} (+${def.sellPrice} Oro)`, 'gold');
    get().saveProgress(true);
    return true;
  },

  upgradeEquippedSlot: (slot) => {
    const s = get();
    const equipped = s.equipment[slot];
    if (!equipped) return false;
    const def = ITEM_CATALOG[equipped.itemId];
    if (!def?.upgradeable) return false;
    const costGold = 60 + equipped.upgradeLevel * 45;
    const crystalInst = s.inventory.find((i) => i.itemId === 'forge_crystal');
    if (!crystalInst) {
      get().pushToast('Necesitas 1 Cristal de Forja para mejorar.', 'warning');
      return false;
    }
    if (s.gold < costGold) {
      get().pushToast(`Necesitas ${costGold} Oro para templar este objeto.`, 'warning');
      return false;
    }
    const { nextList } = removeItemByUid(s.inventory, crystalInst.uid, 1);
    const upgraded: InventoryItemInstance = {
      ...equipped,
      upgradeLevel: equipped.upgradeLevel + 1,
    };
    const nextEq: EquipmentState = { ...s.equipment, [slot]: upgraded };
    const nextDerived = calculateDerivedStats(
      s.classId,
      s.level,
      s.attributes,
      nextEq,
      s.aegisBuffRemaining > 0 ? s.aegisDefenseBonus : 0,
    );
    set({
      gold: s.gold - costGold,
      inventory: nextList,
      equipment: nextEq,
      derived: nextDerived,
    });
    get().pushToast(`¡Forja exitosa! ${def.name} ahora es +${upgraded.upgradeLevel}`, 'gold');
    get().saveProgress(true);
    return true;
  },

  depositToWarehouse: (uid) => {
    const s = get();
    const inst = s.inventory.find((i) => i.uid === uid);
    if (!inst) return false;
    const added = addItemToList(
      s.warehouse,
      inst.itemId,
      1,
      MAX_WAREHOUSE_SLOTS,
      inst.upgradeLevel,
    );
    if (!added.added) {
      get().pushToast('El almacén está lleno.', 'warning');
      return false;
    }
    const removed = removeItemByUid(s.inventory, uid, 1);
    set({ inventory: removed.nextList, warehouse: added.nextList });
    get().saveProgress(true);
    return true;
  },

  withdrawFromWarehouse: (uid) => {
    const s = get();
    const inst = s.warehouse.find((i) => i.uid === uid);
    if (!inst) return false;
    const added = addItemToList(
      s.inventory,
      inst.itemId,
      1,
      MAX_INVENTORY_SLOTS,
      inst.upgradeLevel,
    );
    if (!added.added) {
      get().pushToast('Tu inventario está lleno.', 'warning');
      return false;
    }
    const removed = removeItemByUid(s.warehouse, uid, 1);
    set({ inventory: added.nextList, warehouse: removed.nextList });
    get().saveProgress(true);
    return true;
  },

  spendGold: (amount) => {
    const cleanAmt = Math.floor(amount);
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) return false;
    const s = get();
    if (s.gold < cleanAmt) return false;
    set({ gold: s.gold - cleanAmt });
    get().saveProgress(true);
    return true;
  },

  removeInventoryItemForTrade: (uid, quantity = 1) => {
    const s = get();
    const inst = s.inventory.find((i) => i.uid === uid);
    if (!inst || inst.quantity < quantity) return null;
    const removed = removeItemByUid(s.inventory, uid, quantity);
    set({ inventory: removed.nextList });
    get().saveProgress(true);
    return { ...inst, quantity };
  },

  receiveMarketItem: (itemId, quantity, upgradeLevel, costGold) => {
    const s = get();
    if (s.gold < costGold) return false;
    const added = addItemToList(s.inventory, itemId, quantity, MAX_INVENTORY_SLOTS, upgradeLevel);
    if (!added.added) {
      get().pushToast('Tu inventario está lleno.', 'warning');
      return false;
    }
    set({ gold: s.gold - costGold, inventory: added.nextList });
    get().saveProgress(true);
    return true;
  },

  restoreCancelledMarketItem: (itemId, quantity, upgradeLevel) => {
    const s = get();
    const added = addItemToList(s.inventory, itemId, quantity, MAX_INVENTORY_SLOTS, upgradeLevel);
    if (!added.added) {
      const whAdded = addItemToList(s.warehouse, itemId, quantity, MAX_WAREHOUSE_SLOTS, upgradeLevel);
      if (whAdded.added) {
        set({ warehouse: whAdded.nextList });
        get().saveProgress(true);
        return true;
      }
      return false;
    }
    set({ inventory: added.nextList });
    get().saveProgress(true);
    return true;
  },

  allocateAttribute: (attr) => {
    const s = get();
    if (s.statPoints <= 0) return;
    const nextAttrs: BaseAttributes = { ...s.attributes, [attr]: s.attributes[attr] + 1 };
    const nextDerived = calculateDerivedStats(
      s.classId,
      s.level,
      nextAttrs,
      s.equipment,
      s.aegisBuffRemaining > 0 ? 18 : 0,
    );
    set({
      statPoints: s.statPoints - 1,
      attributes: nextAttrs,
      derived: nextDerived,
      hp: Math.min(nextDerived.maxHp, s.hp + (attr === 'vitality' ? 8 : 0)),
      mp: Math.min(nextDerived.maxMp, s.mp + (attr === 'intelligence' ? 6 : 0)),
    });
    get().saveProgress(true);
  },

  toggleMount: () => {
    const s = get();
    if (!s.equipment.mount) {
      get().pushToast('Equipa el Sello de Corcel Blindado (Mercader Lyra) para montar.', 'info');
      return;
    }
    const nextMounted = !s.mounted;
    set({ mounted: nextMounted });
    get().pushToast(
      nextMounted ? 'Corcel Blindado invocado (+30% Velocidad).' : 'Has desmontado del Corcel.',
      'info',
    );
  },

  toggleAutoCombat: () => {
    const s = get();
    const next = !s.autoCombatEnabled;
    set({ autoCombatEnabled: next });
    get().pushToast(
      next ? 'Combate Automático activado [F].' : 'Combate Automático detenido.',
      next ? 'gold' : 'info',
    );
    get().pushCombatLog(
      next ? 'Combate Automático (Asistente de Caza) activado.' : 'Combate Automático desactivado.',
      'info',
    );
  },

  setAutoCombat: (enabled) => set({ autoCombatEnabled: enabled }),

  setPreviewClassId: (previewClassId) => set({ previewClassId }),

  setPreviewWingsOnCreate: (previewWingsOnCreate) => set({ previewWingsOnCreate }),

  rotatePreviewHero: (deltaRad) =>
    set((s) => ({ previewHeroYawOffset: s.previewHeroYawOffset + deltaRad })),

  acceptQuest: (questId) => {
    const s = get();
    const qDef = INITIAL_QUESTS.find((q) => q.id === questId);
    if (!qDef) return;
    const current = s.quests[questId];
    if (current && current.status !== 'available') return;
    set({
      quests: {
        ...s.quests,
        [questId]: { questId, status: 'active', progress: 0 },
      },
    });
    get().pushToast(`Misión aceptada: ${qDef.title}`, 'gold');
    get().saveProgress(true);
  },

  completeQuest: (questId) => {
    const s = get();
    const qDef = INITIAL_QUESTS.find((q) => q.id === questId);
    const qState = s.quests[questId];
    if (!qDef || !qState || qState.status !== 'ready') return;

    set({
      quests: {
        ...s.quests,
        [questId]: { ...qState, status: 'completed' },
      },
    });
    get().grantRewards({
      exp: qDef.rewardExp,
      gold: qDef.rewardGold,
      items: qDef.rewardItemId ? [{ itemId: qDef.rewardItemId, quantity: 1 }] : [],
    });
    get().pushToast(`¡Misión completada: ${qDef.title}!`, 'gold');
  },

  recordNpcTalk: (npcId) => {
    const s = get();
    let changed = false;
    const nextQuests = { ...s.quests };
    for (const qDef of INITIAL_QUESTS) {
      const st = nextQuests[qDef.id];
      if (st?.status === 'active' && qDef.objectiveType === 'talk' && qDef.targetId === npcId) {
        nextQuests[qDef.id] = { ...st, progress: qDef.requiredCount, status: 'ready' };
        changed = true;
        get().pushToast(`Objetivo completado: ${qDef.title}. Vuelve con Alistair.`, 'gold');
      }
    }
    if (changed) {
      set({ quests: nextQuests });
      get().saveProgress(true);
    }
  },

  pushToast: (text, tone = 'info') => {
    const id = ++toastIdCounter;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 3600);
    }
  },

  pushCombatLog: (text, tone = 'info') => {
    const id = ++logIdCounter;
    const entry: CombatLogEntry = { id, time: formatLogTime(), text, tone };
    set((s) => ({ combatLog: [...s.combatLog.slice(-14), entry] }));
  },

  pushFloatingDamage: (evt) => {
    const id = ++dmgIdCounter;
    set((s) => ({ floatingDamages: [...s.floatingDamages.slice(-11), { ...evt, id }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((s) => ({ floatingDamages: s.floatingDamages.filter((f) => f.id !== id) }));
      }, 950);
    }
  },

  setGraphicsQuality: (graphicsQuality, manual = true) => {
    set({ graphicsQuality, manualQualityOverride: manual });
    const s = get();
    saveGfxPrefs({
      graphicsQuality,
      manualQualityOverride: manual,
      dynamicResolutionEnabled: s.dynamicResolutionEnabled,
      batterySaverMode: s.batterySaverMode,
    });
  },
  resetAutoGraphicsQuality: () => {
    const rec = get().deviceCapabilities.recommendedQuality;
    const label = GRAPHICS_PROFILES[rec].label;
    set({ graphicsQuality: rec, manualQualityOverride: false });
    const s = get();
    saveGfxPrefs({
      graphicsQuality: rec,
      manualQualityOverride: false,
      dynamicResolutionEnabled: s.dynamicResolutionEnabled,
      batterySaverMode: s.batterySaverMode,
    });
    get().pushToast(`Perfil automático aplicado: ${label}`, 'info');
  },
  setDynamicResolutionEnabled: (dynamicResolutionEnabled) => {
    set({ dynamicResolutionEnabled });
    const s = get();
    saveGfxPrefs({
      graphicsQuality: s.graphicsQuality,
      manualQualityOverride: s.manualQualityOverride,
      dynamicResolutionEnabled,
      batterySaverMode: s.batterySaverMode,
    });
  },
  setBatterySaverMode: (batterySaverMode) => {
    set({ batterySaverMode });
    const s = get();
    saveGfxPrefs({
      graphicsQuality: s.graphicsQuality,
      manualQualityOverride: s.manualQualityOverride,
      dynamicResolutionEnabled: s.dynamicResolutionEnabled,
      batterySaverMode,
    });
  },
  setShowPerfMonitor: (showPerfMonitor) => set({ showPerfMonitor }),
  refreshDeviceCapabilities: (deviceCapabilities) => {
    const s = get();
    if (!s.manualQualityOverride && s.graphicsQuality !== deviceCapabilities.recommendedQuality) {
      set({ deviceCapabilities, graphicsQuality: deviceCapabilities.recommendedQuality });
    } else {
      set({ deviceCapabilities });
    }
  },
  toggleMute: () =>
    set((s) => {
      const nextMuted = !s.muted;
      saveAudioCameraPrefs({
        muted: nextMuted,
        audioVolumes: s.audioVolumes,
        cameraShakeIntensity: s.cameraShakeIntensity,
      });
      return { muted: nextMuted };
    }),
  setAudioVolume: (channel, value) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(1, Number(value.toFixed(2))));
      const nextVolumes = { ...s.audioVolumes, [channel]: clamped };
      saveAudioCameraPrefs({
        muted: s.muted,
        audioVolumes: nextVolumes,
        cameraShakeIntensity: s.cameraShakeIntensity,
      });
      return { audioVolumes: nextVolumes };
    }),
  setCameraShakeIntensity: (value) =>
    set((s) => {
      const clamped = Math.max(0, Math.min(1, Number(value.toFixed(2))));
      saveAudioCameraPrefs({
        muted: s.muted,
        audioVolumes: s.audioVolumes,
        cameraShakeIntensity: clamped,
      });
      return { cameraShakeIntensity: clamped };
    }),
  setTouchControlsEnabled: (touchControlsEnabled) => set({ touchControlsEnabled }),
  setCameraZoom: (zoom) =>
    set((s) => ({
      cameraZoom: clampCameraZoom(zoom, s.cameraMinZoom, s.cameraMaxZoom),
    })),
  adjustZoom: (delta) =>
    set((s) => ({
      cameraZoom: clampCameraZoom(s.cameraZoom + delta, s.cameraMinZoom, s.cameraMaxZoom),
    })),
  setCameraZoomLimits: (minZoom, maxZoom) =>
    set((s) => {
      const safeMin = Math.max(0.4, Math.min(0.9, minZoom));
      const safeMax = Math.max(safeMin + 0.4, Math.min(2.4, maxZoom));
      return {
        cameraMinZoom: safeMin,
        cameraMaxZoom: safeMax,
        cameraZoom: clampCameraZoom(s.cameraZoom, safeMin, safeMax),
      };
    }),
  adjustCameraYaw: (deltaRad) =>
    set((s) => ({
      cameraYawOffset: normalizeAngleRad(s.cameraYawOffset + deltaRad),
    })),
  resetCamera: () =>
    set((s) => ({
      cameraZoom: clampCameraZoom(DEFAULT_CAMERA_ZOOM, s.cameraMinZoom, s.cameraMaxZoom),
      cameraYawOffset: 0,
    })),
  setTouchRotateEnabled: (touchRotateEnabled) => set({ touchRotateEnabled }),
  toggleHudHidden: () => set((s) => ({ hudHidden: !s.hudHidden })),
  toggleMobilePlayerExpanded: () => set((s) => ({ mobilePlayerExpanded: !s.mobilePlayerExpanded })),
}));
