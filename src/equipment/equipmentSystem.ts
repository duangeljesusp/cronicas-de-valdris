import { EquipSlot, InventoryItemInstance } from '../items/itemCatalog';

export type EquipmentState = Partial<Record<EquipSlot, InventoryItemInstance>>;

export interface WingVisualConfig {
  id: string;
  name: string;
  primaryColor: number;
  emissiveColor: number;
  wingSpan: number;
  flapSpeed: number;
}

export interface CapeVisualConfig {
  id: string;
  name: string;
  fabricColor: number;
  trimColor: number;
  length: number;
}

export interface MountConfig {
  id: string;
  name: string;
  speedBonus: number;
  bodyColor: number;
  armorColor: number;
}

export const WING_VISUALS: Record<string, WingVisualConfig> = {
  wings_aether: {
    id: 'wings_aether',
    name: 'Alas de Aether Celestial',
    primaryColor: 0x38bdf8,
    emissiveColor: 0x0284c7,
    wingSpan: 2.35,
    flapSpeed: 3.1,
  },
};

export const CAPE_VISUALS: Record<string, CapeVisualConfig> = {
  cape_crimson: {
    id: 'cape_crimson',
    name: 'Capa de la Orden Carmesí',
    fabricColor: 0x7f1d1d,
    trimColor: 0xd4a650,
    length: 1.25,
  },
};

export const MOUNT_CONFIGS: Record<string, MountConfig> = {
  mount_steed: {
    id: 'mount_steed',
    name: 'Corcel Blindado de Valdris',
    speedBonus: 1.5,
    bodyColor: 0x2a2623,
    armorColor: 0x94a3b8,
  },
};

export const EQUIPMENT_SLOT_ORDER: { slot: EquipSlot; label: string }[] = [
  { slot: 'weapon', label: 'Arma' },
  { slot: 'armor', label: 'Armadura' },
  { slot: 'helm', label: 'Casco' },
  { slot: 'gloves', label: 'Guantes' },
  { slot: 'boots', label: 'Botas' },
  { slot: 'wings', label: 'Alas' },
  { slot: 'cape', label: 'Capa' },
  { slot: 'mount', label: 'Montura' },
  { slot: 'pet', label: 'Mascota' },
];
