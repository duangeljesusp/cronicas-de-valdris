export type RegionId =
  | 'valdris_city'
  | 'whispering_forest'
  | 'iron_mountains'
  | 'ashen_desert'
  | 'forgotten_catacombs'
  | 'abyssal_lands';

/** Alias kept for backward compatibility across HUD, portals, and saves */
export type ZoneId = RegionId;

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'fog' | 'storm' | 'snow' | 'sandstorm';

export interface RegionBiomeAtmosphere {
  bgHex: number;
  fogHex: number;
  fogDensityMult: number;
  keyColorHex: number;
  rimColorHex: number;
  groundTintHex: number;
  defaultWeather: WeatherType;
  weatherPool: WeatherType[];
}

export interface WorldZoneDefinition {
  id: RegionId;
  name: string;
  shortName: string;
  subtitle: string;
  levelRange: string;
  dangerTier: 'Seguro' | 'Bajo' | 'Medio' | 'Alto' | 'Extremo';
  safeZone: boolean;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  center: { x: number; z: number };
  waypoint: { x: number; z: number };
  connectedTo: RegionId[];
  atmosphere: RegionBiomeAtmosphere;
  mapColor: string;
  mapBorderColor: string;
  description: string;
}

export interface PortalDefinition {
  id: string;
  label: string;
  regionId: RegionId;
  position: { x: number; z: number };
  targetPosition: { x: number; z: number };
  targetZone: RegionId;
  radius: number;
  colorHex?: number;
}

export interface WorldObstacle {
  id: string;
  regionId: RegionId;
  x: number;
  z: number;
  radius: number;
}

export interface CollectibleNodeDef {
  id: string;
  regionId: RegionId;
  itemId: string;
  label: string;
  x: number;
  z: number;
  respawnSeconds: number;
  visualType: 'herb' | 'ore' | 'crystal' | 'relic';
  colorHex: number;
}

export interface HiddenChestDef {
  id: string;
  regionId: RegionId;
  label: string;
  x: number;
  z: number;
  goldReward: number;
  expReward: number;
  itemId: string;
  itemQty: number;
  respawnSeconds: number;
}

export interface PointOfInterestDef {
  id: string;
  regionId: RegionId;
  name: string;
  kind: 'landmark' | 'camp' | 'dungeon' | 'boss' | 'secret' | 'oasis';
  x: number;
  z: number;
  discoverRadius: number;
}

export interface DynamicWorldEventDef {
  id: string;
  title: string;
  description: string;
  regionId: RegionId;
  kind: 'invasion' | 'roaming_boss' | 'mysterious_portal' | 'ambush' | 'caravan';
  x: number;
  z: number;
  durationSeconds: number;
  rewardGold: number;
  rewardExp: number;
  rewardItemId: string;
  spawnType: 'goblin' | 'wolf' | 'orc' | 'skeleton' | 'demon';
  spawnCount: number;
}

export const WORLD_LIMITS = {
  minX: -140,
  maxX: 140,
  minZ: -44,
  maxZ: 198,
};

export const WORLD_ZONES: Record<RegionId, WorldZoneDefinition> = {
  valdris_city: {
    id: 'valdris_city',
    name: 'Ciudadela de Valdris',
    shortName: 'Valdris',
    subtitle: 'Zona Segura · Capital Amurallada',
    levelRange: 'Nv. 1',
    dangerTier: 'Seguro',
    safeZone: true,
    bounds: { minX: -42, maxX: 42, minZ: -42, maxZ: 26 },
    center: { x: 0, z: -6 },
    waypoint: { x: 0, z: 6.5 },
    connectedTo: ['whispering_forest', 'iron_mountains', 'ashen_desert'],
    mapColor: '#1f2b3f',
    mapBorderColor: '#94a3b8',
    description:
      'Capital fortificada del reino con plaza central, castillo, herrería, mercado, posada, cuarteles, establos, jardines y patrullas de la guardia.',
    atmosphere: {
      bgHex: 0x0e1729,
      fogHex: 0x0e1729,
      fogDensityMult: 0.9,
      keyColorHex: 0xffe0b2,
      rimColorHex: 0x60a5fa,
      groundTintHex: 0x263242,
      defaultWeather: 'clear',
      weatherPool: ['clear', 'cloudy', 'rain'],
    },
  },
  whispering_forest: {
    id: 'whispering_forest',
    name: 'Bosque de los Susurros',
    shortName: 'Bosque',
    subtitle: 'Bosque Antiguo · Ríos, Ruinas y Manadas',
    levelRange: 'Nv. 1–4',
    dangerTier: 'Bajo',
    safeZone: false,
    bounds: { minX: -48, maxX: 48, minZ: 26, maxZ: 112 },
    center: { x: 0, z: 68 },
    waypoint: { x: 0, z: 34.0 },
    connectedTo: ['valdris_city', 'iron_mountains', 'ashen_desert', 'forgotten_catacombs', 'abyssal_lands'],
    mapColor: '#16291d',
    mapBorderColor: '#34d399',
    description:
      'Extenso bosque surcado por un río cristalino, cascadas, campamentos goblins, guaridas de lobos, ruinas arácnidas y senderos hacia el sur.',
    atmosphere: {
      bgHex: 0x0b191c,
      fogHex: 0x0b191c,
      fogDensityMult: 1.05,
      keyColorHex: 0xd9f2e4,
      rimColorHex: 0x38bdf8,
      groundTintHex: 0x1e3322,
      defaultWeather: 'clear',
      weatherPool: ['clear', 'fog', 'rain', 'cloudy'],
    },
  },
  iron_mountains: {
    id: 'iron_mountains',
    name: 'Montañas de Hierro',
    shortName: 'Montañas',
    subtitle: 'Cumbres Heladas · Minas, Orcos y Golems',
    levelRange: 'Nv. 4–7',
    dangerTier: 'Medio',
    safeZone: false,
    bounds: { minX: 42, maxX: 138, minZ: -38, maxZ: 88 },
    center: { x: 90, z: 24 },
    waypoint: { x: 58.0, z: 6.0 },
    connectedTo: ['valdris_city', 'whispering_forest', 'abyssal_lands'],
    mapColor: '#242c38',
    mapBorderColor: '#60a5fa',
    description:
      'Cordillera escarpada con minas de hierro, puente colgante, fortalezas orcas, monolitos de golems y el nido del Dragón Ceniza Vaelgor.',
    atmosphere: {
      bgHex: 0x131b2b,
      fogHex: 0x131b2b,
      fogDensityMult: 1.15,
      keyColorHex: 0xdbeafe,
      rimColorHex: 0x93c5fd,
      groundTintHex: 0x3b4454,
      defaultWeather: 'snow',
      weatherPool: ['snow', 'cloudy', 'fog', 'storm'],
    },
  },
  ashen_desert: {
    id: 'ashen_desert',
    name: 'Desierto de las Cenizas',
    shortName: 'Desierto',
    subtitle: 'Dunas Áridas · Oasis y Templos Enterrados',
    levelRange: 'Nv. 4–7',
    dangerTier: 'Medio',
    safeZone: false,
    bounds: { minX: -138, maxX: -42, minZ: -38, maxZ: 88 },
    center: { x: -90, z: 24 },
    waypoint: { x: -58.0, z: 6.0 },
    connectedTo: ['valdris_city', 'whispering_forest', 'forgotten_catacombs'],
    mapColor: '#3a2c1c',
    mapBorderColor: '#f59e0b',
    description:
      'Mar de dunas y ceniza dorada que oculta un oasis esmeralda, campamentos abandonados y el templo enterrado del Sol Ceniza.',
    atmosphere: {
      bgHex: 0x261c12,
      fogHex: 0x261c12,
      fogDensityMult: 1.1,
      keyColorHex: 0xffd194,
      rimColorHex: 0xf59e0b,
      groundTintHex: 0x7c5e3a,
      defaultWeather: 'sandstorm',
      weatherPool: ['clear', 'sandstorm', 'cloudy'],
    },
  },
  forgotten_catacombs: {
    id: 'forgotten_catacombs',
    name: 'Catacumbas Olvidadas',
    shortName: 'Catacumbas',
    subtitle: 'Mazmorra Subterránea · Trampas y No-Muertos',
    levelRange: 'Nv. 6–9',
    dangerTier: 'Alto',
    safeZone: false,
    bounds: { minX: -124, maxX: -18, minZ: 112, maxZ: 196 },
    center: { x: -72, z: 154 },
    waypoint: { x: -50.0, z: 122.0 },
    connectedTo: ['whispering_forest', 'ashen_desert', 'abyssal_lands'],
    mapColor: '#211830',
    mapBorderColor: '#a855f7',
    description:
      'Criptas milenarias de pasillos abovedados, trampas rúnicas, falanges esqueléticas y la cámara del Señor de las Catacumbas.',
    atmosphere: {
      bgHex: 0x0e0a1a,
      fogHex: 0x0e0a1a,
      fogDensityMult: 1.35,
      keyColorHex: 0xc4b5fd,
      rimColorHex: 0xa855f7,
      groundTintHex: 0x241f30,
      defaultWeather: 'fog',
      weatherPool: ['fog', 'clear'],
    },
  },
  abyssal_lands: {
    id: 'abyssal_lands',
    name: 'Tierras del Abismo',
    shortName: 'Abismo',
    subtitle: 'Territorio Volcánico · Lava, Demonios y Malakor',
    levelRange: 'Nv. 8–12',
    dangerTier: 'Extremo',
    safeZone: false,
    bounds: { minX: 18, maxX: 128, minZ: 112, maxZ: 196 },
    center: { x: 74, z: 154 },
    waypoint: { x: 48.0, z: 122.0 },
    connectedTo: ['whispering_forest', 'iron_mountains', 'forgotten_catacombs'],
    mapColor: '#2c1015',
    mapBorderColor: '#ef4444',
    description:
      'Suelo de obsidiana fracturado por ríos de lava, ruinas demoníacas, élites infernales y el trono del Señor Abisal Malakor.',
    atmosphere: {
      bgHex: 0x1a090d,
      fogHex: 0x1a090d,
      fogDensityMult: 1.25,
      keyColorHex: 0xff9e7d,
      rimColorHex: 0xf43f5e,
      groundTintHex: 0x241216,
      defaultWeather: 'storm',
      weatherPool: ['storm', 'fog', 'clear'],
    },
  },
};

export const ALL_REGION_IDS: RegionId[] = [
  'valdris_city',
  'whispering_forest',
  'iron_mountains',
  'ashen_desert',
  'forgotten_catacombs',
  'abyssal_lands',
];

export const WORLD_PORTALS: PortalDefinition[] = [
  // Valdris <-> Bosque de los Susurros
  {
    id: 'portal_city_to_forest',
    label: 'Portal al Bosque de los Susurros',
    regionId: 'valdris_city',
    position: { x: 0, z: 18.5 },
    targetPosition: { x: 0, z: 33.5 },
    targetZone: 'whispering_forest',
    radius: 2.5,
    colorHex: 0x38bdf8,
  },
  {
    id: 'portal_forest_to_city',
    label: 'Portal de Regreso a Valdris',
    regionId: 'whispering_forest',
    position: { x: -8.5, z: 42.0 },
    targetPosition: { x: 0, z: 8.5 },
    targetZone: 'valdris_city',
    radius: 2.4,
    colorHex: 0x38bdf8,
  },
  // Valdris <-> Montañas de Hierro
  {
    id: 'portal_city_to_mountains',
    label: 'Portal a las Montañas de Hierro',
    regionId: 'valdris_city',
    position: { x: 34.5, z: 6.0 },
    targetPosition: { x: 58.0, z: 6.0 },
    targetZone: 'iron_mountains',
    radius: 2.4,
    colorHex: 0x60a5fa,
  },
  {
    id: 'portal_mountains_to_city',
    label: 'Portal hacia Valdris',
    regionId: 'iron_mountains',
    position: { x: 52.0, z: 12.0 },
    targetPosition: { x: 26.0, z: 6.0 },
    targetZone: 'valdris_city',
    radius: 2.4,
    colorHex: 0x60a5fa,
  },
  // Valdris <-> Desierto de las Cenizas
  {
    id: 'portal_city_to_desert',
    label: 'Portal al Desierto de las Cenizas',
    regionId: 'valdris_city',
    position: { x: -34.5, z: 6.0 },
    targetPosition: { x: -58.0, z: 6.0 },
    targetZone: 'ashen_desert',
    radius: 2.4,
    colorHex: 0xf59e0b,
  },
  {
    id: 'portal_desert_to_city',
    label: 'Portal hacia Valdris',
    regionId: 'ashen_desert',
    position: { x: -52.0, z: 12.0 },
    targetPosition: { x: -26.0, z: 6.0 },
    targetZone: 'valdris_city',
    radius: 2.4,
    colorHex: 0xf59e0b,
  },
  // Bosque <-> Catacumbas Olvidadas
  {
    id: 'portal_forest_to_catacombs',
    label: 'Entrada a las Catacumbas Olvidadas',
    regionId: 'whispering_forest',
    position: { x: -26.0, z: 102.0 },
    targetPosition: { x: -48.0, z: 122.0 },
    targetZone: 'forgotten_catacombs',
    radius: 2.6,
    colorHex: 0xa855f7,
  },
  {
    id: 'portal_catacombs_to_forest',
    label: 'Salida al Bosque de los Susurros',
    regionId: 'forgotten_catacombs',
    position: { x: -42.0, z: 118.0 },
    targetPosition: { x: -20.0, z: 96.0 },
    targetZone: 'whispering_forest',
    radius: 2.4,
    colorHex: 0xa855f7,
  },
  // Bosque <-> Tierras del Abismo
  {
    id: 'portal_forest_to_abyss',
    label: 'Grieta a las Tierras del Abismo',
    regionId: 'whispering_forest',
    position: { x: 26.0, z: 102.0 },
    targetPosition: { x: 46.0, z: 122.0 },
    targetZone: 'abyssal_lands',
    radius: 2.6,
    colorHex: 0xef4444,
  },
  {
    id: 'portal_abyss_to_forest',
    label: 'Retorno al Bosque de los Susurros',
    regionId: 'abyssal_lands',
    position: { x: 40.0, z: 118.0 },
    targetPosition: { x: 20.0, z: 96.0 },
    targetZone: 'whispering_forest',
    radius: 2.4,
    colorHex: 0xef4444,
  },
];

/** Solid building, wall, rock, cliff, and dungeon pillar collision circles across all 6 regions */
export const STATIC_OBSTACLES: WorldObstacle[] = [
  // === REGIÓN 1: CIUDADELA DE VALDRIS ===
  { id: 'fountain', regionId: 'valdris_city', x: 0, z: 0, radius: 3.1 },
  // Grand Citadel Keep flanking towers & rear throne wall (central Throne Hall X: -5.2..5.2, Z: -24..-12 is open & explorable!)
  { id: 'citadel_tower_l', regionId: 'valdris_city', x: -8.6, z: -18.5, radius: 2.5 },
  { id: 'citadel_tower_r', regionId: 'valdris_city', x: 8.6, z: -18.5, radius: 2.5 },
  { id: 'citadel_back_wall', regionId: 'valdris_city', x: 0, z: -26.8, radius: 3.0 },
  { id: 'forge_house', regionId: 'valdris_city', x: 17.5, z: -6.5, radius: 4.5 },
  { id: 'merchant_house', regionId: 'valdris_city', x: -17.5, z: -8.0, radius: 4.4 },
  { id: 'alchemist_house', regionId: 'valdris_city', x: -17.0, z: 6.5, radius: 4.0 },
  { id: 'warehouse_house', regionId: 'valdris_city', x: 17.0, z: 6.5, radius: 4.2 },
  // New expanded Valdris districts (Inn, Barracks, Stables, Gardens Cottages)
  { id: 'inn_griffin', regionId: 'valdris_city', x: -29.0, z: -16.0, radius: 4.8 },
  { id: 'barracks_hall', regionId: 'valdris_city', x: 29.0, z: -16.0, radius: 4.8 },
  { id: 'royal_stables', regionId: 'valdris_city', x: 29.0, z: 14.5, radius: 4.2 },
  { id: 'garden_cottage', regionId: 'valdris_city', x: -29.0, z: 14.5, radius: 4.0 },
  // South Gatehouse Towers (wide central opening X: -6..+6)
  { id: 'wall_s_l1', regionId: 'valdris_city', x: -10.5, z: 22.5, radius: 3.2 },
  { id: 'wall_s_l2', regionId: 'valdris_city', x: -22.5, z: 22.5, radius: 3.6 },
  { id: 'wall_s_r1', regionId: 'valdris_city', x: 10.5, z: 22.5, radius: 3.2 },
  { id: 'wall_s_r2', regionId: 'valdris_city', x: 22.5, z: 22.5, radius: 3.6 },

  // === REGIÓN 2: BOSQUE DE LOS SUSURROS ===
  { id: 'forest_cliff_fall', regionId: 'whispering_forest', x: -38, z: 62, radius: 6.5 },
  { id: 'forest_ruin_p1', regionId: 'whispering_forest', x: -28, z: 78, radius: 2.3 },
  { id: 'forest_ruin_p2', regionId: 'whispering_forest', x: -18, z: 86, radius: 2.3 },
  { id: 'forest_altar_rock', regionId: 'whispering_forest', x: 24, z: 88, radius: 2.6 },
  { id: 'forest_goblin_tent', regionId: 'whispering_forest', x: -25, z: 44, radius: 2.8 },
  { id: 'forest_wolf_den', regionId: 'whispering_forest', x: 28, z: 50, radius: 3.2 },

  // === REGIÓN 3: MONTAÑAS DE HIERRO ===
  { id: 'mtn_peak_north', regionId: 'iron_mountains', x: 86, z: -22, radius: 7.0 },
  // Iron Mine Cave flanking rock jambs (central cave tunnel at x=118, z=-15 is explorable!)
  { id: 'mtn_mine_jamb_l', regionId: 'iron_mountains', x: 112.5, z: -14, radius: 2.3 },
  { id: 'mtn_mine_jamb_r', regionId: 'iron_mountains', x: 123.5, z: -14, radius: 2.3 },
  { id: 'mtn_mine_back', regionId: 'iron_mountains', x: 118.0, z: -22.5, radius: 2.8 },
  { id: 'mtn_orc_hall', regionId: 'iron_mountains', x: 74, z: 46, radius: 4.2 },
  { id: 'mtn_chasm_pillar_l', regionId: 'iron_mountains', x: 84, z: 18, radius: 3.0 },
  { id: 'mtn_chasm_pillar_r', regionId: 'iron_mountains', x: 102, z: 18, radius: 3.0 },
  { id: 'mtn_golem_monolith', regionId: 'iron_mountains', x: 118, z: 52, radius: 3.6 },

  // === REGIÓN 4: DESIERTO DE LAS CENIZAS ===
  { id: 'desert_oasis_rock', regionId: 'ashen_desert', x: -86, z: 12, radius: 4.0 },
  { id: 'desert_temple_core', regionId: 'ashen_desert', x: -118, z: 48, radius: 5.5 },
  { id: 'desert_arch_1', regionId: 'ashen_desert', x: -72, z: 32, radius: 2.4 },
  { id: 'desert_camp_wreck', regionId: 'ashen_desert', x: -76, z: -14, radius: 3.0 },
  { id: 'desert_obelisk_s', regionId: 'ashen_desert', x: -96, z: 68, radius: 2.6 },

  // === REGIÓN 5: CATACUMBAS OLVIDADAS ===
  // Wide vaulted corridor pillars (minimum 7m walkable clearance between pillars!)
  { id: 'cata_pillar_1', regionId: 'forgotten_catacombs', x: -58, z: 134, radius: 2.4 },
  { id: 'cata_pillar_2', regionId: 'forgotten_catacombs', x: -86, z: 134, radius: 2.4 },
  { id: 'cata_pillar_3', regionId: 'forgotten_catacombs', x: -58, z: 154, radius: 2.4 },
  { id: 'cata_pillar_4', regionId: 'forgotten_catacombs', x: -86, z: 154, radius: 2.4 },
  { id: 'cata_throne_back', regionId: 'forgotten_catacombs', x: -72, z: 186, radius: 4.5 },

  // === REGIÓN 6: TIERRAS DEL ABISMO ===
  { id: 'abyss_spire_1', regionId: 'abyssal_lands', x: 54, z: 136, radius: 3.4 },
  { id: 'abyss_spire_2', regionId: 'abyssal_lands', x: 96, z: 136, radius: 3.4 },
  { id: 'abyss_arch_l', regionId: 'abyssal_lands', x: 64, z: 158, radius: 2.6 },
  { id: 'abyss_arch_r', regionId: 'abyssal_lands', x: 92, z: 158, radius: 2.6 },
  { id: 'abyss_citadel_back', regionId: 'abyssal_lands', x: 78, z: 186, radius: 5.2 },
];

export const COLLECTIBLE_NODES: CollectibleNodeDef[] = [
  // Bosque de los Susurros (Flores de Aether)
  { id: 'herb_1', regionId: 'whispering_forest', itemId: 'aether_herb', label: 'Flor de Aether', x: -12, z: 36, respawnSeconds: 22, visualType: 'herb', colorHex: 0x38bdf8 },
  { id: 'herb_2', regionId: 'whispering_forest', itemId: 'aether_herb', label: 'Flor de Aether', x: 15, z: 39, respawnSeconds: 22, visualType: 'herb', colorHex: 0x38bdf8 },
  { id: 'herb_3', regionId: 'whispering_forest', itemId: 'aether_herb', label: 'Flor de Aether', x: -8, z: 54, respawnSeconds: 22, visualType: 'herb', colorHex: 0x38bdf8 },
  { id: 'herb_4', regionId: 'whispering_forest', itemId: 'aether_herb', label: 'Flor de Aether', x: 18, z: 74, respawnSeconds: 22, visualType: 'herb', colorHex: 0x38bdf8 },
  { id: 'herb_5', regionId: 'whispering_forest', itemId: 'aether_herb', label: 'Flor de Aether', x: -24, z: 68, respawnSeconds: 22, visualType: 'herb', colorHex: 0x38bdf8 },
  // Montañas de Hierro (Vetas de Hierro Estelar)
  { id: 'ore_mtn_1', regionId: 'iron_mountains', itemId: 'iron_ore_vein', label: 'Mena de Hierro Estelar', x: 108, z: -6, respawnSeconds: 28, visualType: 'ore', colorHex: 0x93c5fd },
  { id: 'ore_mtn_2', regionId: 'iron_mountains', itemId: 'iron_ore_vein', label: 'Mena de Hierro Estelar', x: 98, z: 34, respawnSeconds: 28, visualType: 'ore', colorHex: 0x93c5fd },
  { id: 'ore_mtn_3', regionId: 'iron_mountains', itemId: 'forge_crystal', label: 'Cristal de Forja Alpino', x: 112, z: 42, respawnSeconds: 36, visualType: 'crystal', colorHex: 0x38bdf8 },
  // Desierto de las Cenizas (Reliquias Solares)
  { id: 'relic_des_1', regionId: 'ashen_desert', itemId: 'sun_amber_relic', label: 'Ámbar de Ceniza', x: -80, z: 22, respawnSeconds: 28, visualType: 'relic', colorHex: 0xfbbf24 },
  { id: 'relic_des_2', regionId: 'ashen_desert', itemId: 'sun_amber_relic', label: 'Ámbar de Ceniza', x: -108, z: 38, respawnSeconds: 28, visualType: 'relic', colorHex: 0xfbbf24 },
  // Catacumbas Olvidadas
  { id: 'soul_cata_1', regionId: 'forgotten_catacombs', itemId: 'bone_shard', label: 'Relicario Rúnico', x: -64, z: 146, respawnSeconds: 30, visualType: 'crystal', colorHex: 0xc084fc },
  // Tierras del Abismo
  { id: 'abyss_shard_1', regionId: 'abyssal_lands', itemId: 'abyssal_shard', label: 'Cristal del Abismo', x: 66, z: 144, respawnSeconds: 35, visualType: 'crystal', colorHex: 0xf43f5e },
  { id: 'abyss_shard_2', regionId: 'abyssal_lands', itemId: 'abyssal_shard', label: 'Cristal del Abismo', x: 90, z: 148, respawnSeconds: 35, visualType: 'crystal', colorHex: 0xf43f5e },
];

export const HIDDEN_CHESTS: HiddenChestDef[] = [
  {
    id: 'chest_forest_altar',
    regionId: 'whispering_forest',
    label: 'Cofre Oculto del Claro Antiguo',
    x: 28,
    z: 86,
    goldReward: 135,
    expReward: 90,
    itemId: 'forge_crystal',
    itemQty: 2,
    respawnSeconds: 95,
  },
  {
    id: 'chest_mountain_mine',
    regionId: 'iron_mountains',
    label: 'Cofre de la Mina Olvidada',
    x: 116,
    z: -4,
    goldReward: 210,
    expReward: 140,
    itemId: 'hp_potion_major',
    itemQty: 3,
    respawnSeconds: 110,
  },
  {
    id: 'chest_desert_oasis',
    regionId: 'ashen_desert',
    label: 'Arcón de la Caravana del Oasis',
    x: -94,
    z: 18,
    goldReward: 220,
    expReward: 150,
    itemId: 'forge_crystal',
    itemQty: 2,
    respawnSeconds: 110,
  },
  {
    id: 'chest_catacombs_crypt',
    regionId: 'forgotten_catacombs',
    label: 'Sarcófago Sellado de Reliquias',
    x: -94,
    z: 162,
    goldReward: 320,
    expReward: 220,
    itemId: 'runic_claymore',
    itemQty: 1,
    respawnSeconds: 150,
  },
  {
    id: 'chest_abyss_vault',
    regionId: 'abyssal_lands',
    label: 'Cofre Maldito de Obsidiana',
    x: 102,
    z: 164,
    goldReward: 420,
    expReward: 300,
    itemId: 'abyssal_shard',
    itemQty: 3,
    respawnSeconds: 160,
  },
];

export const POINTS_OF_INTEREST: PointOfInterestDef[] = [
  { id: 'poi_valdris_plaza', regionId: 'valdris_city', name: 'Plaza del Bastión', kind: 'landmark', x: 0, z: 0, discoverRadius: 18 },
  { id: 'poi_valdris_inn', regionId: 'valdris_city', name: 'Posada del Grifo Dorado', kind: 'landmark', x: -26, z: -12, discoverRadius: 12 },
  { id: 'poi_valdris_barracks', regionId: 'valdris_city', name: 'Cuarteles y Establos', kind: 'landmark', x: 26, z: 0, discoverRadius: 14 },
  { id: 'poi_forest_bridge', regionId: 'whispering_forest', name: 'Puente del Río Susurrante', kind: 'landmark', x: 0, z: 62, discoverRadius: 14 },
  { id: 'poi_forest_goblin_camp', regionId: 'whispering_forest', name: 'Campamento Goblin', kind: 'camp', x: -22, z: 46, discoverRadius: 13 },
  { id: 'poi_forest_spider_ruins', regionId: 'whispering_forest', name: 'Ruinas Arácnidas', kind: 'secret', x: -22, z: 82, discoverRadius: 14 },
  { id: 'poi_mtn_mine', regionId: 'iron_mountains', name: 'Mina de Hierro Estelar', kind: 'landmark', x: 112, z: -8, discoverRadius: 15 },
  { id: 'poi_mtn_dragon', regionId: 'iron_mountains', name: 'Nido de Vaelgor', kind: 'boss', x: 120, z: 16, discoverRadius: 16 },
  { id: 'poi_desert_oasis', regionId: 'ashen_desert', name: 'Oasis de la Media Luna', kind: 'oasis', x: -86, z: 12, discoverRadius: 16 },
  { id: 'poi_desert_temple', regionId: 'ashen_desert', name: 'Templo del Sol Ceniza', kind: 'dungeon', x: -112, z: 46, discoverRadius: 16 },
  { id: 'poi_catacombs_throne', regionId: 'forgotten_catacombs', name: 'Trono del Señor de las Catacumbas', kind: 'boss', x: -72, z: 172, discoverRadius: 16 },
  { id: 'poi_abyss_citadel', regionId: 'abyssal_lands', name: 'Cráter de Malakor', kind: 'boss', x: 78, z: 170, discoverRadius: 16 },
];

export const DYNAMIC_WORLD_EVENTS: DynamicWorldEventDef[] = [
  {
    id: 'evt_goblin_raid_forest',
    title: 'Invasión Goblin en el Puente',
    description: 'Una banda de goblins saqueadores intenta tomar el Puente del Río Susurrante.',
    regionId: 'whispering_forest',
    kind: 'invasion',
    x: 0,
    z: 56,
    durationSeconds: 110,
    rewardGold: 180,
    rewardExp: 165,
    rewardItemId: 'forge_crystal',
    spawnType: 'goblin',
    spawnCount: 3,
  },
  {
    id: 'evt_wolf_pack_ambush',
    title: 'Emboscada de la Manada Alfa',
    description: 'Lobos territoriales acechan el camino del bosque oriental.',
    regionId: 'whispering_forest',
    kind: 'ambush',
    x: 18,
    z: 48,
    durationSeconds: 100,
    rewardGold: 210,
    rewardExp: 190,
    rewardItemId: 'hp_potion_major',
    spawnType: 'wolf',
    spawnCount: 3,
  },
  {
    id: 'evt_orc_caravan_mtn',
    title: 'Asalto a la Caravana de Hierro',
    description: 'Guerreros orcos bloquean el paso hacia la Mina de Hierro.',
    regionId: 'iron_mountains',
    kind: 'caravan',
    x: 78,
    z: 24,
    durationSeconds: 120,
    rewardGold: 280,
    rewardExp: 260,
    rewardItemId: 'iron_ore_vein',
    spawnType: 'orc',
    spawnCount: 2,
  },
  {
    id: 'evt_desert_portal_rift',
    title: 'Portal Misterioso en las Dunas',
    description: 'Una grieta antigua invoca guardianes esqueléticos cerca del Oasis.',
    regionId: 'ashen_desert',
    kind: 'mysterious_portal',
    x: -78,
    z: 36,
    durationSeconds: 115,
    rewardGold: 270,
    rewardExp: 250,
    rewardItemId: 'sun_amber_relic',
    spawnType: 'skeleton',
    spawnCount: 2,
  },
  {
    id: 'evt_abyssal_surge',
    title: 'Fisura Demoníaca del Abismo',
    description: 'Demonios élite emergen de los ríos de lava para cazar intrusos.',
    regionId: 'abyssal_lands',
    kind: 'roaming_boss',
    x: 74,
    z: 142,
    durationSeconds: 130,
    rewardGold: 420,
    rewardExp: 380,
    rewardItemId: 'abyssal_shard',
    spawnType: 'demon',
    spawnCount: 2,
  },
];

export function normalizeZoneId(raw: string | undefined | null): RegionId {
  if (raw === 'training_field') return 'whispering_forest';
  if (raw && raw in WORLD_ZONES) return raw as RegionId;
  return 'valdris_city';
}

export function getZoneAtPosition(x: number, z: number): WorldZoneDefinition {
  // 1. Ciudadela de Valdris (central fortified capital)
  if (z <= 26 && x >= -42 && x <= 42) {
    return WORLD_ZONES.valdris_city;
  }
  // 2. Catacumbas Olvidadas (South-West subterranean region)
  if (z >= 112 && x < 0) {
    return WORLD_ZONES.forgotten_catacombs;
  }
  // 3. Tierras del Abismo (South-East volcanic region)
  if (z >= 112 && x >= 0) {
    return WORLD_ZONES.abyssal_lands;
  }
  // 4. Montañas de Hierro (East)
  if (x > 42) {
    return WORLD_ZONES.iron_mountains;
  }
  // 5. Desierto de las Cenizas (West)
  if (x < -42) {
    return WORLD_ZONES.ashen_desert;
  }
  // 6. Bosque de los Susurros (Central South)
  return WORLD_ZONES.whispering_forest;
}

export function getObstaclesNearInto(
  x: number,
  z: number,
  radius: number,
  out: WorldObstacle[],
): WorldObstacle[] {
  out.length = 0;
  for (let i = 0; i < STATIC_OBSTACLES.length; i++) {
    const obs = STATIC_OBSTACLES[i];
    const maxD = radius + obs.radius;
    const dx = obs.x - x;
    const dz = obs.z - z;
    if (dx * dx + dz * dz <= maxD * maxD) {
      out.push(obs);
    }
  }
  return out;
}

export function getObstaclesNear(x: number, z: number, radius: number): WorldObstacle[] {
  return getObstaclesNearInto(x, z, radius, []);
}
