import { CharacterClassId } from '../classes/classDefinitions';

export type GenderBuild = 'athletic_male' | 'athletic_female' | 'robust_male' | 'slender_female';
export type AgeLook = 'young' | 'seasoned' | 'elder';
export type SkinToneId = 'ivory' | 'fair' | 'warm' | 'olive' | 'bronze' | 'ebony' | 'elven_pale';
export type HairStyleId =
  | 'short_swept'
  | 'long_flowing'
  | 'ponytail'
  | 'braid'
  | 'spiky_warrior'
  | 'wizard_long';
export type HairColorId =
  | 'obsidian'
  | 'chestnut'
  | 'auburn'
  | 'golden'
  | 'silver'
  | 'raven_blue'
  | 'crimson';
export type BeardStyleId = 'none' | 'stubble' | 'trimmed' | 'full_warrior' | 'wizard_long';
export type ScarStyleId = 'none' | 'brow_slash' | 'cheek_scar' | 'arcane_rune';
export type WingStyleId =
  | 'none'
  | 'angelic'
  | 'demonic'
  | 'dark'
  | 'crystalline'
  | 'elemental'
  | 'arcane';

export type StudioCameraPreset = 'front' | 'side' | 'back' | 'face' | 'equipment';
export type HeroAnimationPreview =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'defend'
  | 'skill'
  | 'hit'
  | 'die'
  | 'celebrate'
  | 'jump';
export type EquipmentTierPreview = 'starter' | 'veteran' | 'sovereign';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface CharacterAppearance {
  genderBuild: GenderBuild;
  ageLook: AgeLook;
  skinTone: SkinToneId;
  hairStyle: HairStyleId;
  hairColor: HairColorId;
  eyeColorHex: number;
  beardStyle: BeardStyleId;
  scarStyle: ScarStyleId;
  showHelm: boolean;
  showCape: boolean;
  wingStyle: WingStyleId;
  pointedEars: boolean;
}

export interface SkinTonePalette {
  id: SkinToneId;
  label: string;
  baseHex: string;
  baseNum: number;
  shadowHex: string;
  highlightHex: string;
  blushHex: string;
  lipHex: string;
}

export const SKIN_TONES: Record<SkinToneId, SkinTonePalette> = {
  ivory: {
    id: 'ivory',
    label: 'Marfil',
    baseHex: '#f1d4c0',
    baseNum: 0xf1d4c0,
    shadowHex: '#caa188',
    highlightHex: '#fce8d9',
    blushHex: '#d98a7c',
    lipHex: '#b86c63',
  },
  fair: {
    id: 'fair',
    label: 'Clara',
    baseHex: '#e6be9e',
    baseNum: 0xe6be9e,
    shadowHex: '#ba8d6e',
    highlightHex: '#f5d7be',
    blushHex: '#cf7f6d',
    lipHex: '#ad6258',
  },
  warm: {
    id: 'warm',
    label: 'Cálida',
    baseHex: '#d4a17a',
    baseNum: 0xd4a17a,
    shadowHex: '#a3714d',
    highlightHex: '#e6bb98',
    blushHex: '#be6f58',
    lipHex: '#9c5649',
  },
  olive: {
    id: 'olive',
    label: 'Oliva',
    baseHex: '#c4966c',
    baseNum: 0xc4966c,
    shadowHex: '#916744',
    highlightHex: '#d8b08a',
    blushHex: '#b06a52',
    lipHex: '#8d4f43',
  },
  bronze: {
    id: 'bronze',
    label: 'Bronce',
    baseHex: '#9d6c49',
    baseNum: 0x9d6c49,
    shadowHex: '#6e472c',
    highlightHex: '#b98661',
    blushHex: '#8c4c3a',
    lipHex: '#733d33',
  },
  ebony: {
    id: 'ebony',
    label: 'Ébano',
    baseHex: '#63412d',
    baseNum: 0x63412d,
    shadowHex: '#3f2618',
    highlightHex: '#80573f',
    blushHex: '#593326',
    lipHex: '#4f2c24',
  },
  elven_pale: {
    id: 'elven_pale',
    label: 'Élfica',
    baseHex: '#eedfd4',
    baseNum: 0xeedfd4,
    shadowHex: '#c2aea0',
    highlightHex: '#faf2ec',
    blushHex: '#d89a94',
    lipHex: '#b87474',
  },
};

export const HAIR_COLORS: Record<HairColorId, { id: HairColorId; label: string; hex: number; css: string }> = {
  obsidian: { id: 'obsidian', label: 'Azabache', hex: 0x1b1e28, css: '#1b1e28' },
  chestnut: { id: 'chestnut', label: 'Castaño', hex: 0x4b3022, css: '#4b3022' },
  auburn: { id: 'auburn', label: 'Cobrizo', hex: 0x7c3422, css: '#7c3422' },
  golden: { id: 'golden', label: 'Dorado', hex: 0xd2a452, css: '#d2a452' },
  silver: { id: 'silver', label: 'Plata', hex: 0xd2dae6, css: '#d2dae6' },
  raven_blue: { id: 'raven_blue', label: 'Zafiro Oscuro', hex: 0x203252, css: '#203252' },
  crimson: { id: 'crimson', label: 'Carmesí', hex: 0x7a1c28, css: '#7a1c28' },
};

export const WING_STYLE_OPTIONS: {
  id: WingStyleId;
  label: string;
  subtitle: string;
  primaryColor: number;
  secondaryColor: number;
  emissiveColor: number;
  accentHex: string;
}[] = [
  {
    id: 'none',
    label: 'Sin Alas',
    subtitle: 'Silueta clásica con capa',
    primaryColor: 0x94a3b8,
    secondaryColor: 0x64748b,
    emissiveColor: 0x000000,
    accentHex: '#64748b',
  },
  {
    id: 'angelic',
    label: 'Angelicales',
    subtitle: 'Plumas blancas y filigrana dorada',
    primaryColor: 0xf8fafc,
    secondaryColor: 0xfef3c7,
    emissiveColor: 0xf59e0b,
    accentHex: '#fbbf24',
  },
  {
    id: 'demonic',
    label: 'Demoníacas',
    subtitle: 'Membrana abisal con garras óseas',
    primaryColor: 0x3b0a14,
    secondaryColor: 0xb91c1c,
    emissiveColor: 0xdc2626,
    accentHex: '#ef4444',
  },
  {
    id: 'dark',
    label: 'Oscuras',
    subtitle: 'Plumas de cuervo y humo umbrío',
    primaryColor: 0x1e1b2e,
    secondaryColor: 0x581c87,
    emissiveColor: 0x7c3aed,
    accentHex: '#a855f7',
  },
  {
    id: 'crystalline',
    label: 'Cristalinas',
    subtitle: 'Facetas de zafiro translúcido',
    primaryColor: 0x7dd3fc,
    secondaryColor: 0xe0f2fe,
    emissiveColor: 0x0284c7,
    accentHex: '#38bdf8',
  },
  {
    id: 'elemental',
    label: 'Elementales',
    subtitle: 'Brasas forjadas y energía solar',
    primaryColor: 0xf97316,
    secondaryColor: 0xfde047,
    emissiveColor: 0xea580c,
    accentHex: '#f97316',
  },
  {
    id: 'arcane',
    label: 'Mágicas',
    subtitle: 'Runas etéreas de maná puro',
    primaryColor: 0x38bdf8,
    secondaryColor: 0xa78bfa,
    emissiveColor: 0x6366f1,
    accentHex: '#818cf8',
  },
];

export const GENDER_BUILD_OPTIONS: { id: GenderBuild; label: string }[] = [
  { id: 'athletic_male', label: 'Hombre Atlético' },
  { id: 'robust_male', label: 'Hombre Robusto' },
  { id: 'athletic_female', label: 'Mujer Atlética' },
  { id: 'slender_female', label: 'Mujer Esbelta' },
];

export const HAIR_STYLE_OPTIONS: { id: HairStyleId; label: string }[] = [
  { id: 'short_swept', label: 'Corto Peinado' },
  { id: 'spiky_warrior', label: 'Guerrero' },
  { id: 'ponytail', label: 'Coleta Alta' },
  { id: 'braid', label: 'Trenza Real' },
  { id: 'long_flowing', label: 'Melena Larga' },
  { id: 'wizard_long', label: 'Sabio Largo' },
];

export const BEARD_STYLE_OPTIONS: { id: BeardStyleId; label: string }[] = [
  { id: 'none', label: 'Sin Barba' },
  { id: 'stubble', label: 'Sombra' },
  { id: 'trimmed', label: 'Recortada' },
  { id: 'full_warrior', label: 'Guerrero' },
  { id: 'wizard_long', label: 'Archimago' },
];

export const SCAR_STYLE_OPTIONS: { id: ScarStyleId; label: string }[] = [
  { id: 'none', label: 'Ninguna' },
  { id: 'brow_slash', label: 'Ceja Cortada' },
  { id: 'cheek_scar', label: 'Mejilla' },
  { id: 'arcane_rune', label: 'Runa Facial' },
];

export const DEFAULT_CLASS_APPEARANCES: Record<CharacterClassId, CharacterAppearance> = {
  knight: {
    genderBuild: 'athletic_male',
    ageLook: 'seasoned',
    skinTone: 'fair',
    hairStyle: 'short_swept',
    hairColor: 'chestnut',
    eyeColorHex: 0x3b82f6,
    beardStyle: 'trimmed',
    scarStyle: 'brow_slash',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  mage: {
    genderBuild: 'athletic_male',
    ageLook: 'elder',
    skinTone: 'ivory',
    hairStyle: 'wizard_long',
    hairColor: 'silver',
    eyeColorHex: 0x38bdf8,
    beardStyle: 'wizard_long',
    scarStyle: 'arcane_rune',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  elf: {
    genderBuild: 'slender_female',
    ageLook: 'young',
    skinTone: 'elven_pale',
    hairStyle: 'long_flowing',
    hairColor: 'golden',
    eyeColorHex: 0x10b981,
    beardStyle: 'none',
    scarStyle: 'none',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: true,
  },
  assassin: {
    genderBuild: 'athletic_male',
    ageLook: 'young',
    skinTone: 'warm',
    hairStyle: 'spiky_warrior',
    hairColor: 'obsidian',
    eyeColorHex: 0xa855f7,
    beardStyle: 'stubble',
    scarStyle: 'cheek_scar',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  priest: {
    genderBuild: 'athletic_female',
    ageLook: 'young',
    skinTone: 'fair',
    hairStyle: 'braid',
    hairColor: 'silver',
    eyeColorHex: 0xf59e0b,
    beardStyle: 'none',
    scarStyle: 'none',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  summoner: {
    genderBuild: 'slender_female',
    ageLook: 'seasoned',
    skinTone: 'ivory',
    hairStyle: 'long_flowing',
    hairColor: 'crimson',
    eyeColorHex: 0xf43f5e,
    beardStyle: 'none',
    scarStyle: 'arcane_rune',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  magic_gladiator: {
    genderBuild: 'athletic_male',
    ageLook: 'seasoned',
    skinTone: 'olive',
    hairStyle: 'spiky_warrior',
    hairColor: 'raven_blue',
    eyeColorHex: 0x22d3ee,
    beardStyle: 'stubble',
    scarStyle: 'arcane_rune',
    showHelm: false,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  paladin: {
    genderBuild: 'robust_male',
    ageLook: 'seasoned',
    skinTone: 'fair',
    hairStyle: 'short_swept',
    hairColor: 'golden',
    eyeColorHex: 0xfbbf24,
    beardStyle: 'full_warrior',
    scarStyle: 'none',
    showHelm: false,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
  shadow_ranger: {
    genderBuild: 'athletic_female',
    ageLook: 'young',
    skinTone: 'elven_pale',
    hairStyle: 'ponytail',
    hairColor: 'obsidian',
    eyeColorHex: 0xc084fc,
    beardStyle: 'none',
    scarStyle: 'cheek_scar',
    showHelm: true,
    showCape: true,
    wingStyle: 'none',
    pointedEars: true,
  },
  necromancer_knight: {
    genderBuild: 'robust_male',
    ageLook: 'seasoned',
    skinTone: 'ivory',
    hairStyle: 'long_flowing',
    hairColor: 'silver',
    eyeColorHex: 0xfb7185,
    beardStyle: 'trimmed',
    scarStyle: 'brow_slash',
    showHelm: false,
    showCape: true,
    wingStyle: 'none',
    pointedEars: false,
  },
};

export function getDefaultAppearanceForClass(classId: CharacterClassId): CharacterAppearance {
  return { ...(DEFAULT_CLASS_APPEARANCES[classId] ?? DEFAULT_CLASS_APPEARANCES.knight) };
}

export type LodDetailTier = 'high' | 'medium' | 'low' | 'culled';

/**
 * Pure distance-based LOD tier selector respecting all 4 configurable graphics quality levels.
 */
export function getLodLevelForDistance(distance: number, quality: GraphicsQuality): LodDetailTier {
  const mult = quality === 'ultra' ? 1.35 : quality === 'high' ? 1.0 : quality === 'medium' ? 0.78 : 0.56;
  if (distance <= 20 * mult) return 'high';
  if (distance <= 36 * mult) return 'medium';
  if (distance <= 56 * mult) return 'low';
  return 'culled';
}
