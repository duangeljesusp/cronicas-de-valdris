import React from 'react';
import { CheckCircle2, ScrollText, X } from 'lucide-react';
import { useGameStore } from '../game/gameStore';
import { ITEM_CATALOG } from '../items/itemCatalog';
import { INITIAL_QUESTS } from '../quests/questDefinitions';

interface QuestsPanelProps {
  onNavigateNpc: (npcId: string) => void;
}

export const QuestsPanel: React.FC<QuestsPanelProps> = ({ onNavigateNpc }) => {
  const quests = useGameStore((s) => s.quests);
  const acceptQuest = useGameStore((s) => s.acceptQuest);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Registro de Misiones"
        className="valdris-panel w-full max-w-xl rounded-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-amber-200">
              Crónicas y Misiones
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label="Cerrar misiones"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[80vh] overflow-y-auto valdris-scroll">
          {INITIAL_QUESTS.map((q) => {
            const st = quests[q.id] ?? { questId: q.id, status: 'available', progress: 0 };
            const rewardItem = q.rewardItemId ? ITEM_CATALOG[q.rewardItemId] : null;
            const pct = Math.min(100, Math.round((st.progress / q.requiredCount) * 100));

            return (
              <div
                key={q.id}
                className="rounded border border-slate-700/70 bg-[#0a0f18] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-amber-200">{q.title}</h3>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{q.description}</p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap ${
                      st.status === 'completed'
                        ? 'text-emerald-400'
                        : st.status === 'ready'
                          ? 'text-amber-300'
                          : st.status === 'active'
                            ? 'text-sky-300'
                            : 'text-slate-400'
                    }`}
                  >
                    {st.status === 'completed'
                      ? 'Completada'
                      : st.status === 'ready'
                        ? 'Lista para cobrar'
                        : st.status === 'active'
                          ? 'En curso'
                          : 'Disponible'}
                  </span>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                    <span>{q.targetLabel}</span>
                    <span className="font-mono-num">
                      {st.progress} / {q.requiredCount}
                    </span>
                  </div>
                  <div className="h-1.5 rounded bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-400 font-mono-num">
                    Recompensa: +{q.rewardExp} EXP · +{q.rewardGold} Oro
                    {rewardItem ? ` · ${rewardItem.name}` : ''}
                  </div>

                  <div className="flex items-center gap-2">
                    {st.status === 'available' && (
                      <button
                        type="button"
                        onClick={() => acceptQuest(q.id)}
                        className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs cursor-pointer"
                      >
                        Aceptar
                      </button>
                    )}
                    {st.status === 'active' && q.objectiveType === 'talk' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePanel('none');
                          onNavigateNpc(q.targetId);
                        }}
                        className="px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs cursor-pointer"
                      >
                        Ir al NPC
                      </button>
                    )}
                    {st.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => completeQuest(q.id)}
                        className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
                      >
                        Reclamar Recompensa
                      </button>
                    )}
                    {st.status === 'completed' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
