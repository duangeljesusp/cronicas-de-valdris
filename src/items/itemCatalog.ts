export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'helm'
  | 'gloves'
  | 'boots'
  | 'wings'
  | 'cape'
  | 'mount'
  | 'pet'
  | 'potion'
  | 'material'
  | 'quest';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type EquipSlot =
  | 'weapon'
  | 'armor'
  | 'helm'
  | 'gloves'
  | 'boots'
  | 'wings'
  | 'cape'
  | 'mount'
  | 'pet';

export interface ItemStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
  maxMp?: number;
  critChance?: number; // 0..1
  moveSpeedBonus?: number;
}

export interface ItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  description: string;
  equipSlot?: EquipSlot;
  stackable: boolean;
  maxStack: number;
  price: number;
  sellPrice: number;
  stats?: ItemStats;
  consumeEffect?: {
    hpRestore?: number;
    mpRestore?: number;
  };
  /** Visual styling hook for 3D armor/wings/cape/weapon rendering */
  visualKey?: string;
  /** Ready for future enchantment/enhancement system */
  upgradeable?: boolean;
}

export interface InventoryItemInstance {
  uid: string;
  itemId: string;
  quantity: number;
  upgradeLevel: number; // +0 .. +15 ready for blacksmith enhancement
  enchantment?: string;
}

export const RARITY_META: Record<
  ItemRarity,
  { label: string; color: string; border: string; bg: string }
> = {
  common: {
    label: 'Común',
    color: '#d6d3d1',
    border: 'rgba(168, 162, 158, 0.45)',
    bg: 'rgba(41, 37, 36, 0.72)',
  },
  uncommon: {
    label: 'Poco común',
    color: '#4ade80',
    border: 'rgba(74, 222, 128, 0.5)',
    bg: 'rgba(20, 46, 30, 0.65)',
  },
  rare: {
    label: 'Raro',
    color: '#38bdf8',
    border: 'rgba(56, 189, 248, 0.55)',
    bg: 'rgba(14, 38, 56, 0.68)',
  },
  epic: {
    label: 'Épico',
    color: '#c084fc',
    border: 'rgba(192, 132, 252, 0.58)',
    bg: 'rgba(42, 20, 62, 0.68)',
  },
  legendary: {
    label: 'Legendario',
    color: '#f59e0b',
    border: 'rgba(245, 158, 11, 0.68)',
    bg: 'rgba(58, 34, 10, 0.72)',
  },
};

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  weapon: 'Armas',
  armor: 'Armaduras',
  helm: 'Cascos',
  gloves: 'Guantes',
  boots: 'Botas',
  wings: 'Alas',
  cape: 'Capas',
  mount: 'Monturas',
  pet: 'Mascotas',
  potion: 'Pociones',
  material: 'Materiales',
  quest: 'Misión',
};

export const ITEM_CATALOG: Record<string, ItemDefinition> = {
  iron_greatsword: {
    id: 'iron_greatsword',
    name: 'Mandoble de Acero de Valdris',
    category: 'weapon',
    rarity: 'common',
    description: 'Hoja ancha forjada para los caballeros novatos de la guardia.',
    equipSlot: 'weapon',
    stackable: false,
    maxStack: 1,
    price: 120,
    sellPrice: 45,
    stats: { attack: 16, critChance: 0.03 },
    visualKey: 'steel_blade',
    upgradeable: true,
  },
  runic_claymore: {
    id: 'runic_claymore',
    name: 'Claymore Rúnica del Alba',
    category: 'weapon',
    rarity: 'rare',
    description: 'Mandoble grabado con runas azules que canalizan energía de Aether.',
    equipSlot: 'weapon',
    stackable: false,
    maxStack: 1,
    price: 380,
    sellPrice: 140,
    stats: { attack: 30, critChance: 0.08, maxMp: 15 },
    visualKey: 'runic_blade',
    upgradeable: true,
  },
  sovereign_blade: {
    id: 'sovereign_blade',
    name: 'Hoja del Soberano Carmesí',
    category: 'weapon',
    rarity: 'legendary',
    description: 'Reliquia ardiente templada en el corazón de la ciudadela antigua.',
    equipSlot: 'weapon',
    stackable: false,
    maxStack: 1,
    price: 1200,
    sellPrice: 480,
    stats: { attack: 48, critChance: 0.14, maxHp: 40 },
    visualKey: 'crimson_blade',
    upgradeable: true,
  },
  valdris_plate: {
    id: 'valdris_plate',
    name: 'Coraza de Hierro Templado',
    category: 'armor',
    rarity: 'common',
    description: 'Placas remachadas con escudo heráldico de Valdris.',
    equipSlot: 'armor',
    stackable: false,
    maxStack: 1,
    price: 140,
    sellPrice: 50,
    stats: { defense: 14, maxHp: 35 },
    visualKey: 'iron_plate',
    upgradeable: true,
  },
  aether_plate: {
    id: 'aether_plate',
    name: 'Armadura de Placas de Aether',
    category: 'armor',
    rarity: 'epic',
    description: 'Placas oscuras con filigranas doradas e incrustaciones de cristal azul.',
    equipSlot: 'armor',
    stackable: false,
    maxStack: 1,
    price: 490,
    sellPrice: 190,
    stats: { defense: 26, maxHp: 85, maxMp: 20 },
    visualKey: 'aether_plate',
    upgradeable: true,
  },
  steel_helm: {
    id: 'steel_helm',
    name: 'Yelmo de la Guardia',
    category: 'helm',
    rarity: 'common',
    description: 'Casco cerrado con visor reforzado contra impactos directos.',
    equipSlot: 'helm',
    stackable: false,
    maxStack: 1,
    price: 95,
    sellPrice: 35,
    stats: { defense: 8, maxHp: 20 },
    visualKey: 'steel_helm',
    upgradeable: true,
  },
  crowned_helm: {
    id: 'crowned_helm',
    name: 'Yelmo Coronado del Templario',
    category: 'helm',
    rarity: 'rare',
    description: 'Casco ceremonial con cresta dorada que inspira firmeza en combate.',
    equipSlot: 'helm',
    stackable: false,
    maxStack: 1,
    price: 260,
    sellPrice: 100,
    stats: { defense: 15, maxHp: 45, critChance: 0.03 },
    visualKey: 'crowned_helm',
    upgradeable: true,
  },
  iron_gauntlets: {
    id: 'iron_gauntlets',
    name: 'Guanteletes de Escudero',
    category: 'gloves',
    rarity: 'common',
    description: 'Protección articulada que mejora el agarre del mandoble.',
    equipSlot: 'gloves',
    stackable: false,
    maxStack: 1,
    price: 80,
    sellPrice: 28,
    stats: { attack: 4, defense: 5 },
    visualKey: 'iron_gauntlets',
    upgradeable: true,
  },
  warlord_gauntlets: {
    id: 'warlord_gauntlets',
    name: 'Guanteletes del Campeón',
    category: 'gloves',
    rarity: 'uncommon',
    description: 'Reforzados con placas doradas para impactos demoledores.',
    equipSlot: 'gloves',
    stackable: false,
    maxStack: 1,
    price: 195,
    sellPrice: 70,
    stats: { attack: 9, defense: 9, critChance: 0.04 },
    visualKey: 'gold_gauntlets',
    upgradeable: true,
  },
  iron_greaves: {
    id: 'iron_greaves',
    name: 'Grebas de Marcha',
    category: 'boots',
    rarity: 'common',
    description: 'Botas blindadas equilibradas para patrullas prolongadas.',
    equipSlot: 'boots',
    stackable: false,
    maxStack: 1,
    price: 85,
    sellPrice: 30,
    stats: { defense: 6, moveSpeedBonus: 0.35 },
    visualKey: 'iron_greaves',
    upgradeable: true,
  },
  strider_greaves: {
    id: 'strider_greaves',
    name: 'Botas del Centinela Veloz',
    category: 'boots',
    rarity: 'rare',
    description: 'Forjadas con aleación ligera e hilos de viento arcano.',
    equipSlot: 'boots',
    stackable: false,
    maxStack: 1,
    price: 240,
    sellPrice: 90,
    stats: { defense: 11, moveSpeedBonus: 0.95 },
    visualKey: 'aether_greaves',
    upgradeable: true,
  },
  aether_wings: {
    id: 'aether_wings',
    name: 'Alas de Aether Celestial',
    category: 'wings',
    rarity: 'epic',
    description: 'Alas etéreas de energía azulada que otorgan agilidad y poder majestuoso.',
    equipSlot: 'wings',
    stackable: false,
    maxStack: 1,
    price: 650,
    sellPrice: 250,
    stats: { attack: 10, defense: 10, moveSpeedBonus: 0.85, critChance: 0.05 },
    visualKey: 'wings_aether',
    upgradeable: true,
  },
  crimson_cape: {
    id: 'crimson_cape',
    name: 'Capa de la Orden Carmesí',
    category: 'cape',
    rarity: 'uncommon',
    description: 'Capa tejida con blasón dorado usada por los caballeros juramentados.',
    equipSlot: 'cape',
    stackable: false,
    maxStack: 1,
    price: 160,
    sellPrice: 60,
    stats: { defense: 6, maxHp: 25 },
    visualKey: 'cape_crimson',
    upgradeable: true,
  },
  warhorse_seal: {
    id: 'warhorse_seal',
    name: 'Sello de Corcel Blindado',
    category: 'mount',
    rarity: 'rare',
    description: 'Invoca tu corcel de guerra blindado en 3D con [R] (+30% velocidad de desplazamiento).',
    equipSlot: 'mount',
    stackable: false,
    maxStack: 1,
    price: 340,
    sellPrice: 130,
    stats: { moveSpeedBonus: 1.5, maxHp: 30 },
    visualKey: 'mount_steed',
    upgradeable: false,
  },
  aether_fairy_pet: {
    id: 'aether_fairy_pet',
    name: 'Hada Guardiana de Aether',
    category: 'pet',
    rarity: 'epic',
    description: 'Espíritu luminoso que orbita a tu lado en 3D, elevando tu ataque, maná y probabilidad crítica.',
    equipSlot: 'pet',
    stackable: false,
    maxStack: 1,
    price: 420,
    sellPrice: 160,
    stats: { attack: 8, maxMp: 25, critChance: 0.06 },
    visualKey: 'pet_fairy',
    upgradeable: false,
  },
  hp_potion_small: {
    id: 'hp_potion_small',
    name: 'Poción de Vida Menor',
    category: 'potion',
    rarity: 'common',
    description: 'Elixir carmesí que restaura 75 puntos de vida al instante.',
    stackable: true,
    maxStack: 99,
    price: 25,
    sellPrice: 8,
    consumeEffect: { hpRestore: 75 },
  },
  hp_potion_major: {
    id: 'hp_potion_major',
    name: 'Poción de Vida Mayor',
    category: 'potion',
    rarity: 'uncommon',
    description: 'Destilado alquímico potente que restaura 160 puntos de vida.',
    stackable: true,
    maxStack: 99,
    price: 65,
    sellPrice: 22,
    consumeEffect: { hpRestore: 160 },
  },
  mp_potion_small: {
    id: 'mp_potion_small',
    name: 'Poción de Maná Menor',
    category: 'potion',
    rarity: 'common',
    description: 'Esencia azulada que recupera 50 puntos de maná.',
    stackable: true,
    maxStack: 99,
    price: 25,
    sellPrice: 8,
    consumeEffect: { mpRestore: 50 },
  },
  forge_crystal: {
    id: 'forge_crystal',
    name: 'Cristal de Forja',
    category: 'material',
    rarity: 'rare',
    description: 'Mineral brillante usado por el Herrero para mejorar armas y armaduras (+1).',
    stackable: true,
    maxStack: 50,
    price: 90,
    sellPrice: 35,
  },
  aether_herb: {
    id: 'aether_herb',
    name: 'Flor de Aether',
    category: 'quest',
    rarity: 'uncommon',
    description: 'Planta luminiscente que brota en la Pradera de los Caídos.',
    stackable: true,
    maxStack: 50,
    price: 30,
    sellPrice: 12,
  },
  goblin_fang: {
    id: 'goblin_fang',
    name: 'Colmillo de Goblin',
    category: 'material',
    rarity: 'common',
    description: 'Trofeo obtenido de los goblins saqueadores. Se vende bien al comerciante.',
    stackable: true,
    maxStack: 99,
    price: 20,
    sellPrice: 14,
  },
  bone_shard: {
    id: 'bone_shard',
    name: 'Fragmento Óseo Rúnico',
    category: 'material',
    rarity: 'uncommon',
    description: 'Resto encantado de un esqueleto custodio.',
    stackable: true,
    maxStack: 99,
    price: 45,
    sellPrice: 26,
  },
  iron_ore_vein: {
    id: 'iron_ore_vein',
    name: 'Mena de Hierro Estelar',
    category: 'material',
    rarity: 'rare',
    description: 'Mineral denso extraído de las minas de las Montañas de Hierro.',
    stackable: true,
    maxStack: 50,
    price: 85,
    sellPrice: 48,
  },
  sun_amber_relic: {
    id: 'sun_amber_relic',
    name: 'Ámbar del Sol Ceniza',
    category: 'material',
    rarity: 'rare',
    description: 'Resina fosilizada brillante hallada en las ruinas del Desierto de las Cenizas.',
    stackable: true,
    maxStack: 50,
    price: 95,
    sellPrice: 54,
  },
  abyssal_shard: {
    id: 'abyssal_shard',
    name: 'Esquirla del Abismo',
    category: 'material',
    rarity: 'epic',
    description: 'Cristal volcánico cargado de energía demoníaca de las Tierras del Abismo.',
    stackable: true,
    maxStack: 50,
    price: 170,
    sellPrice: 95,
  },
};

export function getEffectiveItemStats(instance: InventoryItemInstance): ItemStats {
  const def = ITEM_CATALOG[instance.itemId];
  if (!def?.stats) return {};
  const bonusMult = 1 + instance.upgradeLevel * 0.14;
  return {
    attack: def.stats.attack ? Math.round(def.stats.attack * bonusMult) : 0,
    defense: def.stats.defense ? Math.round(def.stats.defense * bonusMult) : 0,
    maxHp: def.stats.maxHp ? Math.round(def.stats.maxHp * bonusMult) : 0,
    maxMp: def.stats.maxMp ? Math.round(def.stats.maxMp * bonusMult) : 0,
    critChance: def.stats.critChance ?? 0,
    moveSpeedBonus: def.stats.moveSpeedBonus ?? 0,
  };
}
