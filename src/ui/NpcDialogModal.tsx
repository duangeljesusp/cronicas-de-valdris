import React, { useState } from 'react';
import { Coins, Hammer, Heart, Shield, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ItemCategoryIconSvg } from '../components/GameSvgIcons';
import { EQUIPMENT_SLOT_ORDER } from '../equipment/equipmentSystem';
import { useGameStore } from '../game/gameStore';
import { ITEM_CATALOG, RARITY_META } from '../items/itemCatalog';
import { RegionId } from '../maps/mapDefinitions';
import { WORLD_NPCS } from '../npc/npcDefinitions';
import { INITIAL_QUESTS } from '../quests/questDefinitions';

interface NpcDialogModalProps {
  onQuickTravel: (zone: RegionId) => void;
}

export const NpcDialogModal: React.FC<NpcDialogModalProps> = ({ onQuickTravel }) => {
  const activeNpcId = useGameStore((s) => s.activeNpcId);
  const closeNpcDialog = useGameStore((s) => s.closeNpcDialog);
  const gold = useGameStore((s) => s.gold);
  const inventory = useGameStore((s) => s.inventory);
  const warehouse = useGameStore((s) => s.warehouse);
  const equipment = useGameStore((s) => s.equipment);
  const quests = useGameStore((s) => s.quests);
  const derived = useGameStore((s) => s.derived);
  const muted = useGameStore((s) => s.muted);

  const buyItemFromNpc = useGameStore((s) => s.buyItemFromNpc);
  const sellItemToNpc = useGameStore((s) => s.sellItemToNpc);
  const upgradeEquippedSlot = useGameStore((s) => s.upgradeEquippedSlot);
  const depositToWarehouse = useGameStore((s) => s.depositToWarehouse);
  const withdrawFromWarehouse = useGameStore((s) => s.withdrawFromWarehouse);
  const acceptQuest = useGameStore((s) => s.acceptQuest);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const healPlayer = useGameStore((s) => s.healPlayer);
  const pushToast = useGameStore((s) => s.pushToast);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const [tab, setTab] = useState<'primary' | 'secondary'>('primary');

  if (!activeNpcId) return null;
  const npc = WORLD_NPCS.find((n) => n.id === activeNpcId);
  if (!npc) return null;

  const crystalCount = inventory
    .filter((i) => i.itemId === 'forge_crystal')
    .reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 sm:p-6 pointer-events-auto">
      <div
        role="dialog"
        aria-label={`${npc.name} — ${npc.title}`}
        className="valdris-panel w-full max-w-2xl max-h-[88vh] rounded-lg flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">{npc.name}</h2>
            <p className="text-xs text-slate-400">{npc.title}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-sm font-mono-num font-bold text-amber-300">
              <Coins className="w-4 h-4 text-amber-400" />
              {gold}
            </span>
            <button
              type="button"
              onClick={closeNpcDialog}
              aria-label="Cerrar ventana de NPC"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Greeting */}
        <div className="px-4 py-3 bg-[#090d16] border-b border-slate-800 text-xs text-slate-200 leading-relaxed">
          «{npc.greeting}»
        </div>

        {/* Body tailored to each of the 6 NPCs */}
        <div className="p-4 overflow-y-auto valdris-scroll space-y-3">
          {/* 1. QUEST MASTER */}
          {npc.role === 'quest_master' && (
            <div className="space-y-2.5">
              {INITIAL_QUESTS.map((q) => {
                const st = quests[q.id] ?? { questId: q.id, status: 'available', progress: 0 };
                return (
                  <div
                    key={q.id}
                    className="rounded border border-slate-700/70 bg-[#0b101b] p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <h3 className="font-display text-sm font-bold text-amber-200">{q.title}</h3>
                      <p className="text-xs text-slate-300 mt-0.5">{q.description}</p>
                      <p className="text-[11px] text-slate-400 mt-1 font-mono-num">
                        Progreso: {st.progress}/{q.requiredCount} · Recompensa: {q.rewardExp} EXP, {q.rewardGold} Oro
                      </p>
                    </div>
                    {st.status === 'available' && (
                      <button
                        type="button"
                        onClick={() => acceptQuest(q.id)}
                        className="px-3.5 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Aceptar Misión
                      </button>
                    )}
                    {st.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => completeQuest(q.id)}
                        className="px-3.5 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Completar
                      </button>
                    )}
                    {st.status === 'active' && (
                      <span className="text-xs text-sky-300 whitespace-nowrap">En progreso</span>
                    )}
                    {st.status === 'completed' && (
                      <span className="text-xs text-emerald-400 whitespace-nowrap">Entregada</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. MERCHANT & 3. ALCHEMIST */}
          {(npc.role === 'merchant' || npc.role === 'alchemist') && (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('primary')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    tab === 'primary'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#101624] text-slate-300 border border-slate-700'
                  }`}
                >
                  Comprar
                </button>
                <button
                  type="button"
                  onClick={() => setTab('secondary')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    tab === 'secondary'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#101624] text-slate-300 border border-slate-700'
                  }`}
                >
                  Vender de mi Mochila
                </button>
              </div>

              {tab === 'primary' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(npc.shopItemIds ?? []).map((itemId) => {
                    const def = ITEM_CATALOG[itemId];
                    if (!def) return null;
                    const rarity = RARITY_META[def.rarity];
                    return (
                      <div
                        key={itemId}
                        className="rounded border border-slate-700/70 bg-[#0a0f18] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded valdris-slot flex items-center justify-center shrink-0">
                            <ItemCategoryIconSvg
                              category={def.category}
                              tint={rarity.color}
                              className="w-5 h-5"
                            />
                          </div>
                          <div className="min-w-0">
                            <div
                              className="text-xs font-bold truncate"
                              style={{ color: rarity.color }}
                            >
                              {def.name}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {def.description}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => buyItemFromNpc(itemId)}
                          className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono-num font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {def.price} G
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {inventory.map((inst) => {
                    const def = ITEM_CATALOG[inst.itemId];
                    if (!def) return null;
                    return (
                      <div
                        key={inst.uid}
                        className="rounded border border-slate-700/70 bg-[#0a0f18] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {def.name} {inst.quantity > 1 ? `x${inst.quantity}` : ''}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Venta: {def.sellPrice} Oro c/u
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => sellItemToNpc(inst.uid)}
                          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-xs whitespace-nowrap cursor-pointer"
                        >
                          Vender 1
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* 4. BLACKSMITH (Upgrade + Shop) */}
          {npc.role === 'blacksmith' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('primary')}
                    className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                      tab === 'primary'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#101624] text-slate-300 border border-slate-700'
                    }`}
                  >
                    Mejorar Equipo (+1)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('secondary')}
                    className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                      tab === 'secondary'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#101624] text-slate-300 border border-slate-700'
                    }`}
                  >
                    Armería
                  </button>
                </div>
                <span className="text-xs text-sky-300 font-mono-num">
                  Cristales de Forja: {crystalCount}
                </span>
              </div>

              {tab === 'primary' ? (
                <div className="space-y-2">
                  {EQUIPMENT_SLOT_ORDER.filter(({ slot }) => Boolean(equipment[slot])).map(
                    ({ slot, label }) => {
                      const inst = equipment[slot]!;
                      const def = ITEM_CATALOG[inst.itemId];
                      if (!def?.upgradeable) return null;
                      const cost = 60 + inst.upgradeLevel * 45;
                      return (
                        <div
                          key={slot}
                          className="rounded border border-slate-700/70 bg-[#0a0f18] p-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Hammer className="w-4 h-4 text-orange-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-100 truncate">
                                {def.name} +{inst.upgradeLevel} → +{inst.upgradeLevel + 1}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {label} · +14% estadísticas · Coste: {cost} Oro + 1 Cristal
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => upgradeEquippedSlot(slot)}
                            className="px-3 py-1.5 rounded bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs whitespace-nowrap cursor-pointer"
                          >
                            Forjar
                          </button>
                        </div>
                      );
                    },
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(npc.shopItemIds ?? []).map((itemId) => {
                    const def = ITEM_CATALOG[itemId];
                    if (!def) return null;
                    return (
                      <div
                        key={itemId}
                        className="rounded border border-slate-700/70 bg-[#0a0f18] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div
                            className="text-xs font-bold truncate"
                            style={{ color: RARITY_META[def.rarity].color }}
                          >
                            {def.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{def.description}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => buyItemFromNpc(itemId)}
                          className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono-num font-bold text-xs whitespace-nowrap cursor-pointer"
                        >
                          {def.price} G
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* 5. WAREHOUSE KEEPER */}
          {npc.role === 'warehouse' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded border border-slate-700/70 bg-[#090d16] p-3">
                <h3 className="font-display text-xs font-bold text-amber-200 mb-2">
                  Tu Mochila ({inventory.length})
                </h3>
                <div className="space-y-1.5 max-h-56 overflow-y-auto valdris-scroll">
                  {inventory.map((inst) => {
                    const def = ITEM_CATALOG[inst.itemId];
                    if (!def) return null;
                    return (
                      <div
                        key={inst.uid}
                        className="flex items-center justify-between gap-2 text-xs bg-[#101624] px-2 py-1.5 rounded"
                      >
                        <span className="truncate text-slate-200">
                          {def.name} {inst.quantity > 1 ? `x${inst.quantity}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => depositToWarehouse(inst.uid)}
                          className="px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-600 text-white text-[11px] shrink-0 cursor-pointer"
                        >
                          Depositar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded border border-slate-700/70 bg-[#090d16] p-3">
                <h3 className="font-display text-xs font-bold text-sky-300 mb-2">
                  Almacén de Valdris ({warehouse.length})
                </h3>
                <div className="space-y-1.5 max-h-56 overflow-y-auto valdris-scroll">
                  {warehouse.length === 0 ? (
                    <p className="text-xs text-slate-500">El almacén está vacío.</p>
                  ) : (
                    warehouse.map((inst) => {
                      const def = ITEM_CATALOG[inst.itemId];
                      if (!def) return null;
                      return (
                        <div
                          key={inst.uid}
                          className="flex items-center justify-between gap-2 text-xs bg-[#101624] px-2 py-1.5 rounded"
                        >
                          <span className="truncate text-slate-200">
                            {def.name} {inst.quantity > 1 ? `x${inst.quantity}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => withdrawFromWarehouse(inst.uid)}
                            className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold text-[11px] shrink-0 cursor-pointer"
                          >
                            Retirar
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 6. COMBAT INSTRUCTOR */}
          {npc.role === 'instructor' && (
            <div className="space-y-3">
              <div className="rounded border border-slate-700/70 bg-[#0a0f18] p-3 text-xs text-slate-300 space-y-1.5">
                <div className="font-display text-sm font-bold text-amber-200 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-400" />
                  Doctrina del Caballero
                </div>
                <p>
                  1. Haz clic sobre un enemigo (o pulsa Tab) para fijar objetivo y ver su barra de vida.
                </p>
                <p>
                  2. Usa <strong>Embestida Templaria [2]</strong> para acortar distancia, seguido de{' '}
                  <strong>Tajo Carmesí [1]</strong> contra grupos.
                </p>
                <p>
                  3. Activa <strong>Égida de Aether [3]</strong> antes de enfrentarte a Esqueletos Custodios.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    healPlayer(derived.maxHp, derived.maxMp);
                    soundEngine.playPotion(muted);
                    pushToast('Sir Kaelen ha restaurado completamente tu Vida y Maná.', 'info');
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer"
                >
                  <Heart className="w-4 h-4" />
                  <span>Restaurar Vida y Maná</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeNpcDialog();
                    onQuickTravel('whispering_forest');
                  }}
                  className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  Ir al Bosque de los Susurros
                </button>
              </div>
            </div>
          )}

          {/* 7. PRIESTESS & SKILL MASTER (SERAPHINA) */}
          {npc.role === 'priest_master' && (
            <div className="space-y-3">
              <div className="rounded border border-amber-500/35 bg-[#0a0f18] p-3 text-xs text-slate-300 space-y-1.5">
                <div className="font-display text-sm font-bold text-amber-200 flex items-center gap-2">
                  <Heart className="w-4 h-4 text-amber-400" />
                  Santuario de la Luz de Valdris
                </div>
                <p>
                  Sacerdotisa Seraphina bendice a los aventureros de las diez sendas y consagra sus habilidades arcanas y marciales.
                </p>
                <p className="text-slate-400">
                  Recibe su bendición antes de enfrentar al Gólem de Basalto, al Dragón de Ceniza Vaelgor o al Señor Abisal Malakor.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    healPlayer(derived.maxHp, derived.maxMp);
                    soundEngine.playLevelUp(muted);
                    pushToast('Sacerdotisa Seraphina te ha concedido la Bendición de Luz (HP/MP al máximo).', 'info');
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer"
                >
                  <Heart className="w-4 h-4" />
                  <span>Recibir Bendición de Luz (HP/MP)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeNpcDialog();
                    setActivePanel('skills');
                  }}
                  className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  Abrir Libro de Habilidades [K]
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
