export type CharacterClassId =
  | 'knight'
  | 'mage'
  | 'elf'
  | 'assassin'
  | 'priest'
  | 'summoner'
  | 'magic_gladiator'
  | 'paladin'
  | 'shadow_ranger'
  | 'necromancer_knight';

export type PrimaryScalingStat =
  | 'strength'
  | 'agility'
  | 'intelligence'
  | 'hybrid_str_int'
  | 'hybrid_agi_str';

export type CombatStyle = 'melee' | 'ranged';

export interface BaseAttributes {
  strength: number;
  agility: number;
  intelligence: number;
  vitality: number;
}

export interface CharacterClassDefinition {
  id: CharacterClassId;
  name: string;
  title: string;
  role: string;
  weaponStyle: string;
  description: string;
  playableInPrototype: boolean;
  isHybrid: boolean;
  hybridOrigin?: string;
  combatStyle: CombatStyle;
  primaryStat: PrimaryScalingStat;
  projectileColor: number;
  accentColor: string;
  baseAttributes: BaseAttributes;
  baseMoveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  skillIds: string[];
}

export const CHARACTER_CLASSES: Record<CharacterClassId, CharacterClassDefinition> = {
  knight: {
    id: 'knight',
    name: 'Caballero',
    title: 'Guardián de la Corona de Hierro',
    role: 'Cuerpo a cuerpo · Vanguardia',
    weaponStyle: 'Mandobles, espadas y escudos pesados',
    description:
      'Maestro del acero forjado en Valdris. Combina golpes devastadores con armadura pesada y barreras de Aether.',
    playableInPrototype: true,
    isHybrid: false,
    combatStyle: 'melee',
    primaryStat: 'strength',
    projectileColor: 0x7dd3fc,
    accentColor: '#d4a650',
    baseAttributes: { strength: 18, agility: 11, intelligence: 8, vitality: 17 },
    baseMoveSpeed: 6.4,
    attackRange: 3.0,
    attackCooldown: 0.92,
    skillIds: ['crimson_cleave', 'templar_charge', 'aether_aegis', 'celestial_judgment'],
  },
  mage: {
    id: 'mage',
    name: 'Mago',
    title: 'Arcanista del Observatorio',
    role: 'Daño mágico a distancia',
    weaponStyle: 'Bastón rúnico y orbe arcano',
    description:
      'Canaliza tormentas elementales y descargas de fuego estelar para diezmar hordas desde gran distancia.',
    playableInPrototype: true,
    isHybrid: false,
    combatStyle: 'ranged',
    primaryStat: 'intelligence',
    projectileColor: 0x38bdf8,
    accentColor: '#38bdf8',
    baseAttributes: { strength: 7, agility: 11, intelligence: 22, vitality: 12 },
    baseMoveSpeed: 6.2,
    attackRange: 8.8,
    attackCooldown: 1.05,
    skillIds: ['mage_fire_nova', 'mage_star_bolt', 'mage_arcane_barrier', 'mage_astral_meteor'],
  },
  elf: {
    id: 'elf',
    name: 'Elfa',
    title: 'Centinela del Bosque Plateado',
    role: 'Precisión a distancia · Soporte',
    weaponStyle: 'Arco largo élfico y flechas benditas',
    description:
      'Arquera ágil que alterna lluvias de flechas perforantes con bendiciones curativas del bosque.',
    playableInPrototype: true,
    isHybrid: false,
    combatStyle: 'ranged',
    primaryStat: 'agility',
    projectileColor: 0x34d399,
    accentColor: '#34d399',
    baseAttributes: { strength: 9, agility: 22, intelligence: 13, vitality: 12 },
    baseMoveSpeed: 7.0,
    attackRange: 9.2,
    attackCooldown: 0.78,
    skillIds: ['elf_arrow_rain', 'elf_piercing_shot', 'elf_forest_blessing', 'elf_starfall_volley'],
  },
  assassin: {
    id: 'assassin',
    name: 'Asesino',
    title: 'Sombra de las Catacumbas',
    role: 'Velocidad · Golpes críticos',
    weaponStyle: 'Dagas gemelas y hojas sombrías',
    description:
      'Se desliza entre las sombras para asestar impactos críticos letales con una velocidad vertiginosa.',
    playableInPrototype: true,
    isHybrid: false,
    combatStyle: 'melee',
    primaryStat: 'agility',
    projectileColor: 0xc084fc,
    accentColor: '#c084fc',
    baseAttributes: { strength: 13, agility: 23, intelligence: 9, vitality: 12 },
    baseMoveSpeed: 7.3,
    attackRange: 2.8,
    attackCooldown: 0.65,
    skillIds: ['assassin_shadow_spin', 'assassin_phantom_step', 'assassin_shadow_veil', 'assassin_abyssal_exec'],
  },
  priest: {
    id: 'priest',
    name: 'Sacerdote',
    title: 'Portador de la Llama Blanca',
    role: 'Curación · Magia sagrada',
    weaponStyle: 'Cetro sagrado y reliquia de luz',
    description:
      'Restaura vitalidad al instante, levanta escudos benditos y castiga a los enemigos con fuego sagrado.',
    playableInPrototype: true,
    isHybrid: false,
    combatStyle: 'ranged',
    primaryStat: 'intelligence',
    projectileColor: 0xfbbf24,
    accentColor: '#fbbf24',
    baseAttributes: { strength: 8, agility: 10, intelligence: 21, vitality: 16 },
    baseMoveSpeed: 6.2,
    attackRange: 8.0,
    attackCooldown: 1.0,
    skillIds: ['priest_holy_pulse', 'priest_light_lance', 'priest_valdris_prayer', 'priest_divine_wrath'],
  },
  summoner: {
    id: 'summoner',
    name: 'Invocador',
    title: 'Tejedor del Abismo',
    role: 'Magia oscura · Espíritu aliado',
    weaponStyle: 'Báculo abisal y espectro familiar',
    description:
      'Comanda un espíritu abisal que lo acompaña en batalla, lanzando maldiciones que drenan la esencia enemiga.',
    playableInPrototype: true,
    isHybrid: false,
    combatStyle: 'ranged',
    primaryStat: 'intelligence',
    projectileColor: 0xf43f5e,
    accentColor: '#f43f5e',
    baseAttributes: { strength: 8, agility: 12, intelligence: 22, vitality: 13 },
    baseMoveSpeed: 6.3,
    attackRange: 8.4,
    attackCooldown: 0.98,
    skillIds: ['summoner_spectral_burst', 'summoner_void_claw', 'summoner_soul_pact', 'summoner_abyss_cataclysm'],
  },

  // --- 4 CLASES HÍBRIDAS ---
  magic_gladiator: {
    id: 'magic_gladiator',
    name: 'Gladiador Mágico',
    title: 'Hoja Arcana de Valdris',
    role: 'Híbrido · Espada y Magia',
    weaponStyle: 'Espada rúnica + Orbe elemental',
    description:
      'Fusión de Caballero y Mago. Empuña acero encantado y desata tormentas arcanas tanto cuerpo a cuerpo como a media distancia.',
    playableInPrototype: true,
    isHybrid: true,
    hybridOrigin: 'Caballero + Mago',
    combatStyle: 'melee',
    primaryStat: 'hybrid_str_int',
    projectileColor: 0x22d3ee,
    accentColor: '#22d3ee',
    baseAttributes: { strength: 16, agility: 12, intelligence: 18, vitality: 14 },
    baseMoveSpeed: 6.7,
    attackRange: 4.2,
    attackCooldown: 0.84,
    skillIds: ['mg_plasma_slash', 'mg_thunder_thrust', 'mg_runic_armor', 'mg_arcane_blades'],
  },
  paladin: {
    id: 'paladin',
    name: 'Paladín',
    title: 'Cruzado de la Aurora',
    role: 'Híbrido · Tanque y Curación',
    weaponStyle: 'Martillo sagrado y escudo dorado',
    description:
      'Fusión de Caballero y Sacerdote. Vanguardia casi indestructible capaz de curarse en pleno combate y desatar consagraciones divinas.',
    playableInPrototype: true,
    isHybrid: true,
    hybridOrigin: 'Caballero + Sacerdote',
    combatStyle: 'melee',
    primaryStat: 'hybrid_str_int',
    projectileColor: 0xfde047,
    accentColor: '#fde047',
    baseAttributes: { strength: 16, agility: 10, intelligence: 15, vitality: 19 },
    baseMoveSpeed: 6.3,
    attackRange: 3.2,
    attackCooldown: 0.92,
    skillIds: ['pal_dawn_hammer', 'pal_sacred_charge', 'pal_redeeming_light', 'pal_consecration'],
  },
  shadow_ranger: {
    id: 'shadow_ranger',
    name: 'Cazador Sombrío',
    title: 'Acechador del Eclipse',
    role: 'Híbrido · Arco y Sombras',
    weaponStyle: 'Arco nocturno y dagas de eclipse',
    description:
      'Fusión de Elfa y Asesino. Combina disparos envenenados a distancia con golpes críticos fulminantes y evasión sombría.',
    playableInPrototype: true,
    isHybrid: true,
    hybridOrigin: 'Elfa + Asesino',
    combatStyle: 'ranged',
    primaryStat: 'hybrid_agi_str',
    projectileColor: 0xa855f7,
    accentColor: '#a855f7',
    baseAttributes: { strength: 14, agility: 22, intelligence: 11, vitality: 12 },
    baseMoveSpeed: 7.2,
    attackRange: 8.6,
    attackCooldown: 0.72,
    skillIds: ['sr_venom_volley', 'sr_phantom_arrow', 'sr_night_cloak', 'sr_eclipse_rain'],
  },
  necromancer_knight: {
    id: 'necromancer_knight',
    name: 'Caballero Abisal',
    title: 'Soberano de las Almas',
    role: 'Híbrido · Acero Oscuro y Drenaje',
    weaponStyle: 'Mandoble abisal y espíritu espectral',
    description:
      'Fusión de Caballero e Invocador. Guerrero de armadura negra que roba vida con sus ataques oscuros y comanda fuerzas del vacío.',
    playableInPrototype: true,
    isHybrid: true,
    hybridOrigin: 'Caballero + Invocador',
    combatStyle: 'melee',
    primaryStat: 'hybrid_str_int',
    projectileColor: 0xfb7185,
    accentColor: '#fb7185',
    baseAttributes: { strength: 17, agility: 11, intelligence: 16, vitality: 16 },
    baseMoveSpeed: 6.5,
    attackRange: 3.4,
    attackCooldown: 0.88,
    skillIds: ['nk_soul_reaper', 'nk_void_charge', 'nk_necrotic_aegis', 'nk_abyss_judgment'],
  },
};

export const BASE_CLASS_LIST: CharacterClassDefinition[] = [
  CHARACTER_CLASSES.knight,
  CHARACTER_CLASSES.mage,
  CHARACTER_CLASSES.elf,
  CHARACTER_CLASSES.assassin,
  CHARACTER_CLASSES.priest,
  CHARACTER_CLASSES.summoner,
];

export const HYBRID_CLASS_LIST: CharacterClassDefinition[] = [
  CHARACTER_CLASSES.magic_gladiator,
  CHARACTER_CLASSES.paladin,
  CHARACTER_CLASSES.shadow_ranger,
  CHARACTER_CLASSES.necromancer_knight,
];

export const CLASS_LIST: CharacterClassDefinition[] = [
  ...BASE_CLASS_LIST,
  ...HYBRID_CLASS_LIST,
];
