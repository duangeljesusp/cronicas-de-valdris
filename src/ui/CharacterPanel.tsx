import React from 'react';
import { Flame, Plus, Swords, X } from 'lucide-react';
import {
  BASE_CLASS_LIST,
  BaseAttributes,
  CHARACTER_CLASSES,
  HYBRID_CLASS_LIST,
} from '../classes/classDefinitions';
import { HeroPortraitSvg } from '../components/GameSvgIcons';
import { useGameStore } from '../game/gameStore';

const ATTR_META: { key: keyof BaseAttributes; label: string; effect: string }[] = [
  { key: 'strength', label: 'Fuerza', effect: 'Aumenta poder físico de ataque y habilidades cuerpo a cuerpo' },
  { key: 'agility', label: 'Agilidad', effect: 'Aumenta golpe crítico, precisión de arco/dagas y velocidad' },
  { key: 'intelligence', label: 'Inteligencia', effect: 'Aumenta poder mágico, habilidades híbridas y Maná máximo' },
  { key: 'vitality', label: 'Vitalidad', effect: 'Aumenta Vida máxima y resistencia física' },
];

export const CharacterPanel: React.FC = () => {
  const name = useGameStore((s) => s.name);
  const classId = useGameStore((s) => s.classId);
  const level = useGameStore((s) => s.level);
  const exp = useGameStore((s) => s.exp);
  const expToNext = useGameStore((s) => s.expToNext);
  const hp = useGameStore((s) => s.hp);
  const mp = useGameStore((s) => s.mp);
  const attributes = useGameStore((s) => s.attributes);
  const derived = useGameStore((s) => s.derived);
  const statPoints = useGameStore((s) => s.statPoints);
  const killsCount = useGameStore((s) => s.killsCount);
  const mounted = useGameStore((s) => s.mounted);
  const hasMount = useGameStore((s) => Boolean(s.equipment.mount));
  const allocateAttribute = useGameStore((s) => s.allocateAttribute);
  const switchCharacterClass = useGameStore((s) => s.switchCharacterClass);
  const toggleMount = useGameStore((s) => s.toggleMount);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const cls = CHARACTER_CLASSES[classId] ?? CHARACTER_CLASSES.knight;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Hoja de Personaje"
        className="valdris-panel-ornate w-full max-w-xl rounded-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <h2 className="font-display text-lg font-bold text-amber-200">Personaje y Clases</h2>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label="Cerrar personaje"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[84vh] overflow-y-auto valdris-scroll">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <HeroPortraitSvg
                classId={classId}
                className="w-14 h-14 rounded border border-amber-500/50 shrink-0"
              />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-lg font-bold text-white">{name}</h3>
                  {cls.isHybrid && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/45 text-cyan-200 font-semibold">
                      HÍBRIDO · {cls.hybridOrigin}
                    </span>
                  )}
                </div>
                <p className="text-xs text-amber-300">
                  {cls.name} · Nivel {level} · {cls.combatStyle === 'ranged' ? 'A distancia' : 'Cuerpo a cuerpo'}
                </p>
                <p className="text-[11px] text-slate-400 font-mono-num">
                  EXP: {exp} / {expToNext} · Enemigos derrotados: {killsCount}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleMount}
              className={`px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer shrink-0 ${
                mounted
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : hasMount
                    ? 'bg-[#121a29] border-amber-500/45 text-amber-200 hover:bg-[#1c263b]'
                    : 'bg-[#0e131e] border-slate-700 text-slate-400'
              }`}
            >
              {mounted ? 'Desmontar' : 'Montura'}
            </button>
          </div>

          {/* Derived Combat Stats */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded bg-[#0a0f18] border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Vida</div>
              <div className="font-mono-num text-sm font-bold text-rose-400">
                {Math.round(hp)} / {derived.maxHp}
              </div>
            </div>
            <div className="rounded bg-[#0a0f18] border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Maná</div>
              <div className="font-mono-num text-sm font-bold text-sky-400">
                {Math.round(mp)} / {derived.maxMp}
              </div>
            </div>
            <div className="rounded bg-[#0a0f18] border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Ataque</div>
              <div className="font-mono-num text-sm font-bold text-amber-300">{derived.attack}</div>
            </div>
            <div className="rounded bg-[#0a0f18] border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Defensa</div>
              <div className="font-mono-num text-sm font-bold text-slate-200">{derived.defense}</div>
            </div>
            <div className="rounded bg-[#0a0f18] border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Crítico</div>
              <div className="font-mono-num text-sm font-bold text-emerald-300">
                {Math.round(derived.critChance * 100)}%
              </div>
            </div>
            <div className="rounded bg-[#0a0f18] border border-slate-800 p-2.5">
              <div className="text-[10px] text-slate-400">Alcance</div>
              <div className="font-mono-num text-sm font-bold text-sky-200">
                {derived.attackRange.toFixed(1)}m
              </div>
            </div>
          </div>

          {/* Quick Class Switcher (All 10 Unlocked Base + Hybrid Classes) */}
          <div className="rounded border border-cyan-500/30 bg-[#080d17] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="font-display text-xs font-bold text-cyan-200">
                Cambiar de Clase (10 Desbloqueadas)
              </span>
              <span className="text-[10px] text-slate-400">Conserva nivel, oro y botín</span>
            </div>

            <div className="text-[10px] font-display font-bold text-amber-300/90 flex items-center gap-1 mb-1">
              <Swords className="w-3 h-3" />
              <span>CLASES BASE</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-2.5">
              {BASE_CLASS_LIST.map((item) => {
                const active = item.id === classId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchCharacterClass(item.id)}
                    className={`px-2 py-1.5 rounded border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-950/50 text-amber-100'
                        : 'border-slate-700/80 bg-[#0e1522] text-slate-300 hover:border-amber-400/50'
                    }`}
                  >
                    <HeroPortraitSvg classId={item.id} className="w-6 h-6 rounded shrink-0" />
                    <span className="text-[11px] font-semibold truncate">{item.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-[10px] font-display font-bold text-cyan-300 flex items-center gap-1 mb-1">
              <Flame className="w-3 h-3" />
              <span>CLASES HÍBRIDAS</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {HYBRID_CLASS_LIST.map((item) => {
                const active = item.id === classId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchCharacterClass(item.id)}
                    className={`px-2 py-1.5 rounded border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'border-cyan-400 bg-cyan-950/55 text-cyan-100'
                        : 'border-cyan-500/30 bg-[#0c1424] text-slate-200 hover:border-cyan-400/70'
                    }`}
                  >
                    <HeroPortraitSvg classId={item.id} className="w-7 h-7 rounded shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">{item.name}</div>
                      <div className="text-[9px] text-cyan-300/85 truncate">{item.hybridOrigin}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Attributes & Stat Point Allocation */}
          <div className="rounded border border-amber-500/25 bg-[#090d16] p-3">
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-display text-xs font-bold text-amber-200">Atributos Base</span>
              <span className="text-xs font-mono-num text-emerald-300">
                Puntos disponibles: {statPoints}
              </span>
            </div>
            <div className="space-y-2">
              {ATTR_META.map((a) => (
                <div
                  key={a.key}
                  className="flex items-center justify-between gap-2 py-1 border-b border-slate-800/70 last:border-b-0"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{a.label}</div>
                    <div className="text-[10px] text-slate-400">{a.effect}</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num text-sm font-bold text-amber-300">
                      {attributes[a.key]}
                    </span>
                    <button
                      type="button"
                      disabled={statPoints <= 0}
                      onClick={() => allocateAttribute(a.key)}
                      aria-label={`Aumentar ${a.label}`}
                      className="w-7 h-7 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-30 text-slate-950 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
