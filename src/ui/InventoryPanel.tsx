import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Coins, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ItemCategoryIconSvg } from '../components/GameSvgIcons';
import { EQUIPMENT_SLOT_ORDER } from '../equipment/equipmentSystem';
import { useGameStore } from '../game/gameStore';
import { compareItemWithEquipped, MAX_INVENTORY_SLOTS } from '../inventory/inventoryLogic';
import {
  CATEGORY_LABELS,
  getEffectiveItemStats,
  ITEM_CATALOG,
  ItemCategory,
  RARITY_META,
} from '../items/itemCatalog';

type FilterTab = 'all' | 'gear' | 'accessories' | 'consumables' | 'materials';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'gear', label: 'Equipo' },
  { id: 'accessories', label: 'Alas y Capas' },
  { id: 'consumables', label: 'Pociones' },
  { id: 'materials', label: 'Materiales' },
];

function matchesFilter(cat: ItemCategory, filter: FilterTab): boolean {
  if (filter === 'all') return true;
  if (filter === 'gear') return ['weapon', 'armor', 'helm', 'gloves', 'boots'].includes(cat);
  if (filter === 'accessories') return ['wings', 'cape', 'mount', 'pet'].includes(cat);
  if (filter === 'consumables') return cat === 'potion';
  return cat === 'material' || cat === 'quest';
}

export const InventoryPanel: React.FC = () => {
  const inventory = useGameStore((s) => s.inventory);
  const equipment = useGameStore((s) => s.equipment);
  const gold = useGameStore((s) => s.gold);
  const muted = useGameStore((s) => s.muted);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const equipItem = useGameStore((s) => s.equipItem);
  const unequipSlot = useGameStore((s) => s.unequipSlot);
  const useConsumableByUid = useGameStore((s) => s.useConsumableByUid);
  const moveInventoryItem = useGameStore((s) => s.moveInventoryItem);

  const [filter, setFilter] = useState<FilterTab>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(inventory[0]?.uid ?? null);

  const filteredItems = inventory.filter((inst) => {
    const def = ITEM_CATALOG[inst.itemId];
    return def ? matchesFilter(def.category, filter) : false;
  });

  const selectedInst = inventory.find((i) => i.uid === selectedUid) ?? filteredItems[0] ?? null;
  const selectedDef = selectedInst ? ITEM_CATALOG[selectedInst.itemId] : null;
  const selectedStats = selectedInst ? getEffectiveItemStats(selectedInst) : null;
  const comparison = selectedInst && selectedDef?.equipSlot
    ? compareItemWithEquipped(selectedInst, equipment)
    : null;
  const selectedRealIndex = selectedInst ? inventory.findIndex((i) => i.uid === selectedInst.uid) : -1;

  const renderDiff = (val: number, suffix = '') => {
    if (val === 0) return null;
    const positive = val > 0;
    return (
      <span className={`ml-1.5 font-mono-num text-[11px] ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
        ({positive ? '+' : ''}
        {val}
        {suffix})
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 sm:p-6 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Inventario y Equipamiento"
        className="valdris-panel-ornate w-full max-w-4xl max-h-[90vh] rounded-lg flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-lg font-bold text-amber-200">
              Inventario y Equipamiento
            </h2>
            <span className="text-xs text-slate-400 font-mono-num">
              {inventory.length}/{MAX_INVENTORY_SLOTS} espacios
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-sm font-mono-num font-semibold text-amber-300">
              <Coins className="w-4 h-4 text-amber-400" />
              <span>{gold}</span>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Cerrar inventario"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 overflow-y-auto valdris-scroll">
          {/* Left: Equipped Slots */}
          <div className="md:col-span-4 space-y-2">
            <h3 className="font-display text-xs font-semibold text-slate-300 tracking-wider">
              Equipamiento Activo
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-1.5">
              {EQUIPMENT_SLOT_ORDER.map(({ slot, label }) => {
                const inst = equipment[slot];
                const def = inst ? ITEM_CATALOG[inst.itemId] : null;
                const rarity = def ? RARITY_META[def.rarity] : null;

                return (
                  <div
                    key={slot}
                    className="valdris-slot rounded px-2.5 py-2 flex items-center justify-between gap-2"
                    style={rarity ? { borderColor: rarity.border } : undefined}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded bg-[#111827] flex items-center justify-center shrink-0">
                        <ItemCategoryIconSvg
                          category={def?.category ?? slot}
                          tint={rarity?.color ?? '#64748b'}
                          className="w-4 h-4"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400 leading-none">{label}</div>
                        <div
                          className="text-xs font-medium truncate mt-0.5"
                          style={{ color: rarity?.color ?? '#64748b' }}
                        >
                          {def
                            ? `${def.name}${inst && inst.upgradeLevel > 0 ? ` +${inst.upgradeLevel}` : ''}`
                            : 'Vacío'}
                        </div>
                      </div>
                    </div>

                    {inst && (
                      <button
                        type="button"
                        onClick={() => unequipSlot(slot)}
                        className="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center: Backpack Grid & Filters */}
          <div className="md:col-span-5 flex flex-col">
            <div className="flex items-center gap-1 flex-wrap mb-3">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-[#101624] text-slate-300 hover:text-white border border-slate-700/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredItems.length === 0 ? (
              <div className="flex-1 min-h-[160px] rounded border border-slate-800 bg-[#090d15] flex items-center justify-center text-xs text-slate-500">
                No hay objetos en esta categoría.
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {filteredItems.map((inst) => {
                  const def = ITEM_CATALOG[inst.itemId];
                  if (!def) return null;
                  const rarity = RARITY_META[def.rarity];
                  const isSelected = selectedInst?.uid === inst.uid;

                  return (
                    <button
                      key={inst.uid}
                      type="button"
                      onClick={() => setSelectedUid(inst.uid)}
                      aria-label={def.name}
                      style={{
                        borderColor: isSelected ? '#fbbf24' : rarity.border,
                        backgroundColor: rarity.bg,
                      }}
                      className={`relative rounded p-2 flex flex-col items-center justify-center aspect-square border transition-transform cursor-pointer ${
                        isSelected ? 'ring-1 ring-amber-400 scale-[1.02]' : 'hover:brightness-110'
                      }`}
                    >
                      <ItemCategoryIconSvg
                        category={def.category}
                        tint={rarity.color}
                        className="w-7 h-7"
                      />
                      <span className="mt-1 text-[10px] text-slate-200 truncate w-full text-center leading-tight">
                        {def.name.split(' ')[0]}
                      </span>
                      {inst.quantity > 1 && (
                        <span className="absolute bottom-1 right-1.5 text-[10px] font-mono-num font-bold text-white hud-text-shadow">
                          x{inst.quantity}
                        </span>
                      )}
                      {inst.upgradeLevel > 0 && (
                        <span className="absolute top-1 left-1.5 text-[10px] font-mono-num font-bold text-amber-300">
                          +{inst.upgradeLevel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Selected Item Inspector & Stat Comparison */}
          <div className="md:col-span-3 rounded border border-amber-500/25 bg-[#090d16] p-3.5 flex flex-col justify-between">
            {selectedInst && selectedDef ? (
              <>
                <div>
                  <div className="flex items-start gap-2.5 mb-2">
                    <div className="w-10 h-10 rounded valdris-slot flex items-center justify-center shrink-0">
                      <ItemCategoryIconSvg
                        category={selectedDef.category}
                        tint={RARITY_META[selectedDef.rarity].color}
                        className="w-6 h-6"
                      />
                    </div>
                    <div className="min-w-0">
                      <h4
                        className="font-display text-sm font-bold leading-snug"
                        style={{ color: RARITY_META[selectedDef.rarity].color }}
                      >
                        {selectedDef.name}
                        {selectedInst.upgradeLevel > 0 ? ` +${selectedInst.upgradeLevel}` : ''}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {RARITY_META[selectedDef.rarity].label} · {CATEGORY_LABELS[selectedDef.category]}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed mb-3">
                    {selectedDef.description}
                  </p>

                  {selectedStats && selectedDef.equipSlot && (
                    <div className="space-y-1 text-xs border-t border-slate-800 pt-2.5 mb-3">
                      <div className="text-[10px] text-slate-400 mb-1">
                        Estadísticas (comparado con equipado)
                      </div>
                      {(selectedStats.attack || comparison?.attackDiff) ? (
                        <div className="text-slate-200">
                          Ataque: <strong className="font-mono-num">+{selectedStats.attack ?? 0}</strong>
                          {comparison && renderDiff(comparison.attackDiff)}
                        </div>
                      ) : null}
                      {(selectedStats.defense || comparison?.defenseDiff) ? (
                        <div className="text-slate-200">
                          Defensa: <strong className="font-mono-num">+{selectedStats.defense ?? 0}</strong>
                          {comparison && renderDiff(comparison.defenseDiff)}
                        </div>
                      ) : null}
                      {(selectedStats.maxHp || comparison?.maxHpDiff) ? (
                        <div className="text-slate-200">
                          Vida Máx.: <strong className="font-mono-num">+{selectedStats.maxHp ?? 0}</strong>
                          {comparison && renderDiff(comparison.maxHpDiff)}
                        </div>
                      ) : null}
                      {(selectedStats.maxMp || comparison?.maxMpDiff) ? (
                        <div className="text-slate-200">
                          Maná Máx.: <strong className="font-mono-num">+{selectedStats.maxMp ?? 0}</strong>
                          {comparison && renderDiff(comparison.maxMpDiff)}
                        </div>
                      ) : null}
                      {selectedStats.critChance ? (
                        <div className="text-slate-200">
                          Crítico:{' '}
                          <strong className="font-mono-num">
                            +{Math.round(selectedStats.critChance * 100)}%
                          </strong>
                        </div>
                      ) : null}
                      {selectedStats.moveSpeedBonus ? (
                        <div className="text-slate-200">
                          Velocidad:{' '}
                          <strong className="font-mono-num">+{selectedStats.moveSpeedBonus}</strong>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {selectedDef.consumeEffect && (
                    <div className="text-xs text-emerald-300 border-t border-slate-800 pt-2.5 mb-3">
                      {selectedDef.consumeEffect.hpRestore && (
                        <div>Restaura +{selectedDef.consumeEffect.hpRestore} HP</div>
                      )}
                      {selectedDef.consumeEffect.mpRestore && (
                        <div>Restaura +{selectedDef.consumeEffect.mpRestore} MP</div>
                      )}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400 font-mono-num">
                    Valor venta: {selectedDef.sellPrice} Oro
                  </div>
                </div>

                <div className="space-y-2 mt-4">
                  {selectedDef.equipSlot && (
                    <button
                      type="button"
                      onClick={() => equipItem(selectedInst.uid)}
                      className="w-full py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Equipar
                    </button>
                  )}

                  {selectedDef.consumeEffect && (
                    <button
                      type="button"
                      onClick={() => {
                        if (useConsumableByUid(selectedInst.uid)) {
                          soundEngine.playPotion(muted);
                        }
                      }}
                      className="w-full py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer"
                    >
                      Usar Poción
                    </button>
                  )}

                  {selectedRealIndex >= 0 && inventory.length > 1 && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={selectedRealIndex === 0}
                        onClick={() => moveInventoryItem(selectedRealIndex, selectedRealIndex - 1)}
                        className="py-1.5 rounded border border-slate-700 bg-[#111827] hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-300 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>Subir</span>
                      </button>
                      <button
                        type="button"
                        disabled={selectedRealIndex === inventory.length - 1}
                        onClick={() => moveInventoryItem(selectedRealIndex, selectedRealIndex + 1)}
                        className="py-1.5 rounded border border-slate-700 bg-[#111827] hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-300 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Bajar</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500 my-auto text-center">
                Selecciona un objeto para inspeccionar sus atributos.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
