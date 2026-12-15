import { BaseAttributes, CharacterClassId } from '../classes/classDefinitions';
import { CharacterAppearance } from '../characters/characterAppearance';
import { EquipmentState } from '../equipment/equipmentSystem';
import { InventoryItemInstance } from '../items/itemCatalog';
import { RegionId } from '../maps/mapDefinitions';
import { QuestProgressState } from '../quests/questDefinitions';

export interface CharacterSaveData {
  version: number;
  savedAt: string;
  name: string;
  classId: CharacterClassId;
  appearance?: CharacterAppearance;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  gold: number;
  statPoints: number;
  attributes: BaseAttributes;
  position: { x: number; z: number };
  inventory: InventoryItemInstance[];
  warehouse: InventoryItemInstance[];
  equipment: EquipmentState;
  quests: Record<string, QuestProgressState>;
  killsCount: number;
  discoveredRegions?: RegionId[];
  discoveredPois?: string[];
}

export interface PersistenceAdapter {
  readonly backendName: string;
  saveCharacter(data: CharacterSaveData): boolean;
  loadCharacter(): CharacterSaveData | null;
  clearCharacter(): void;
}

const SAVE_STORAGE_KEY = 'aetherion_valdris_save_v1';

/**
 * Browser-local persistence adapter (localStorage).
 * Architecture prepared to swap in Firestore / PostgreSQL API persistence without changing game state logic.
 */
export class LocalStoragePersistenceAdapter implements PersistenceAdapter {
  readonly backendName = 'Almacenamiento Local (Preparado para Firestore / PostgreSQL)';

  saveCharacter(data: CharacterSaveData): boolean {
    if (typeof window === 'undefined') return false;
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  loadCharacter(): CharacterSaveData | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CharacterSaveData;
      if (!parsed || typeof parsed.name !== 'string' || !parsed.classId) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clearCharacter(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export const persistenceService: PersistenceAdapter = new LocalStoragePersistenceAdapter();
