import { EquipmentState } from '../equipment/equipmentSystem';
import {
  getEffectiveItemStats,
  InventoryItemInstance,
  ITEM_CATALOG,
  ItemStats,
} from '../items/itemCatalog';

export const MAX_INVENTORY_SLOTS = 28;
export const MAX_WAREHOUSE_SLOTS = 24;

let uidCounter = 1;
export function createItemUid(prefix = 'item'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function addItemToList(
  list: InventoryItemInstance[],
  itemId: string,
  quantity: number,
  maxSlots: number,
  upgradeLevel = 0,
): { nextList: InventoryItemInstance[]; added: boolean } {
  const def = ITEM_CATALOG[itemId];
  if (!def || quantity <= 0) {
    return { nextList: list, added: false };
  }

  const next = list.map((entry) => ({ ...entry }));
  let remaining = quantity;

  if (def.stackable) {
    for (const slot of next) {
      if (slot.itemId === itemId && slot.quantity < def.maxStack) {
        const space = def.maxStack - slot.quantity;
        const put = Math.min(space, remaining);
        slot.quantity += put;
        remaining -= put;
        if (remaining <= 0) break;
      }
    }
  }

  while (remaining > 0) {
    if (next.length >= maxSlots) {
      return { nextList: list, added: false };
    }
    const put = def.stackable ? Math.min(def.maxStack, remaining) : 1;
    next.push({
      uid: createItemUid(itemId),
      itemId,
      quantity: put,
      upgradeLevel,
    });
    remaining -= put;
  }

  return { nextList: next, added: true };
}

export function removeItemByUid(
  list: InventoryItemInstance[],
  uid: string,
  quantity = 1,
): { nextList: InventoryItemInstance[]; removed?: InventoryItemInstance } {
  const idx = list.findIndex((i) => i.uid === uid);
  if (idx === -1) return { nextList: list };

  const target = list[idx];
  const next = list.map((entry) => ({ ...entry }));

  if (target.quantity > quantity) {
    next[idx].quantity -= quantity;
    return {
      nextList: next,
      removed: { ...target, quantity },
    };
  }

  const [removed] = next.splice(idx, 1);
  return { nextList: next, removed };
}

export function countItemInInventory(list: InventoryItemInstance[], itemId: string): number {
  return list.reduce((sum, item) => (item.itemId === itemId ? sum + item.quantity : sum), 0);
}

export function moveItemInInventory(
  list: InventoryItemInstance[],
  fromIndex: number,
  toIndex: number,
): InventoryItemInstance[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function compareItemWithEquipped(
  candidate: InventoryItemInstance,
  equipment: EquipmentState,
): {
  attackDiff: number;
  defenseDiff: number;
  maxHpDiff: number;
  maxMpDiff: number;
  critDiff: number;
  speedDiff: number;
} {
  const def = ITEM_CATALOG[candidate.itemId];
  const candStats: ItemStats = getEffectiveItemStats(candidate);
  const currentInst = def?.equipSlot ? equipment[def.equipSlot] : undefined;
  const currStats: ItemStats = currentInst ? getEffectiveItemStats(currentInst) : {};

  return {
    attackDiff: (candStats.attack ?? 0) - (currStats.attack ?? 0),
    defenseDiff: (candStats.defense ?? 0) - (currStats.defense ?? 0),
    maxHpDiff: (candStats.maxHp ?? 0) - (currStats.maxHp ?? 0),
    maxMpDiff: (candStats.maxMp ?? 0) - (currStats.maxMp ?? 0),
    critDiff: Number(((candStats.critChance ?? 0) - (currStats.critChance ?? 0)).toFixed(3)),
    speedDiff: Number(((candStats.moveSpeedBonus ?? 0) - (currStats.moveSpeedBonus ?? 0)).toFixed(2)),
  };
}
